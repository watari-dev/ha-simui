import type { Block, BlockSpan, DashboardConfig, SurfaceOverride } from './types';
import type { HassSource } from '../types';

// The layout lives in Home Assistant, per user, so every phone and tablet shows the same.
// localStorage keeps a copy for the sample home and for the moment Home Assistant is slow.

const KEY = 'simui:dashboard:v2';

/** Normalize a block: earlier configs stored `size`; the contract renamed it to `span`. */
function migrateBlock(b: Block): Block {
  const legacy = b as Block & { size?: BlockSpan };
  const span: BlockSpan = b.span ?? legacy.size ?? 1;
  const next = { ...b, span };
  delete (next as { size?: unknown }).size;
  return next;
}

// Back-compat: map old `size`→`span` and bump v2 → v3 (adds the `overrides` map for
// edited category surfaces). Idempotent, so it's safe to run on a v3 config too.
function migrate(value: unknown): DashboardConfig | null {
  const config = value as DashboardConfig | null | undefined;
  const version = (config as { version?: number } | null | undefined)?.version;
  if (!config || (version !== 2 && version !== 3)) return null;
  const overrides: Record<string, SurfaceOverride> = {};
  for (const [k, ov] of Object.entries(config.overrides ?? {})) {
    overrides[k] = { ...ov, blocks: (ov.blocks ?? []).map(migrateBlock) };
  }
  return {
    ...config, // fields from a newer version survive a trip through this one
    version: 3,
    overrides,
    rooms: (config.rooms ?? []).map((room) => ({ ...room, blocks: (room.blocks ?? []).map(migrateBlock) })),
  };
}

function local(): DashboardConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function keep(config: DashboardConfig): void {
  try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* private window */ }
}

export interface Loaded {
  config: DashboardConfig | null;
  /** Home Assistant did not answer: show the copy, but do not save over what it has. */
  unsure: boolean;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What this page loaded or sent lately. Home Assistant repeats it back, and a late echo must not undo a newer edit. */
const sent: string[] = [];

type Answer = { value?: unknown };
/** What Home Assistant has saved. A question sent as the line drops is never answered, so it does not wait for ever. */
async function ask(source: HassSource, ms: number): Promise<Answer | undefined> {
  const r = source.connection!.sendMessagePromise<Answer>({ type: 'frontend/get_user_data', key: KEY } as never);
  return Promise.race([r.then((x) => x ?? {}, () => undefined), wait(ms).then(() => undefined)]);
}

export async function loadDashboard(source: HassSource): Promise<Loaded> {
  if (!source.connection) return { config: local(), unsure: false };
  for (const pause of [0, 400, 1500]) {
    if (pause) await wait(pause);
    const res = await ask(source, 4000);
    if (!res) continue;
    sent.push(JSON.stringify(res.value));
    return { config: migrate(res.value), unsure: false };
  }
  return { config: local(), unsure: true };
}

/** `false`: Home Assistant did not take it. The copy in this browser is kept either way. */
export async function saveDashboard(source: HassSource, config: DashboardConfig): Promise<boolean> {
  keep(config);
  const conn = source.connection;
  if (!conn) return true;
  sent.push(JSON.stringify(config));
  if (sent.length > 20) sent.shift();
  try {
    // A message sent just as the line drops is never answered at all.
    return await Promise.race([
      conn.sendMessagePromise({ type: 'frontend/set_user_data', key: KEY, value: config } as never).then(() => true),
      wait(10_000).then(() => false),
    ]);
  } catch {
    return false;
  }
}

/** What Home Assistant has, and whether those are only our own words coming back. */
export interface Heard { config: DashboardConfig | null; echo: boolean }

function heard(value: unknown): Heard {
  const config = migrate(value);
  // Our words come back in order, once each. Heard, they are done with: the same layout later on
  // is another device putting it back.
  const at = sent.indexOf(JSON.stringify(value));
  if (at >= 0) sent.splice(0, at + 1);
  else if (config) keep(config);
  return { config, echo: !config || at >= 0 };
}

/** Ask once more. `undefined`: still no answer. */
export async function askDashboard(source: HassSource): Promise<Heard | undefined> {
  const r = source.connection && await ask(source, 10_000);
  return r && heard(r.value);
}

/** Follow edits made on another phone or tablet. */
export function watchDashboard(source: HassSource, onHeard: (h: Heard) => void): () => void {
  const conn = source.connection;
  if (!conn) return () => {};
  const offs: (() => void)[] = [];
  let gone = false;
  let following = false;
  // Older versions of Home Assistant cannot tell us: look again when the page comes back.
  const look = () => {
    if (!document.hidden) void askDashboard(source).then((h) => { if (h && !gone) onHeard(h); });
  };
  const follow = () => {
    if (following || gone) return;
    conn.subscribeMessage<Answer>((m) => { if (!gone) onHeard(heard(m?.value)); }, { type: 'frontend/subscribe_user_data', key: KEY } as never).then(
      (u) => { following = true; if (gone) void u(); else offs.push(() => void u()); },
      () => {
        following = true;
        if (gone) return;
        document.addEventListener('visibilitychange', look);
        offs.push(() => document.removeEventListener('visibilitychange', look));
      },
    );
  };
  follow();
  // Asked while the line was down, the first one is never answered.
  conn.addEventListener('ready', follow);
  const again = window.setInterval(() => { if (following) window.clearInterval(again); else follow(); }, 15_000);
  return () => { gone = true; window.clearInterval(again); conn.removeEventListener('ready', follow); offs.forEach((f) => f()); };
}
