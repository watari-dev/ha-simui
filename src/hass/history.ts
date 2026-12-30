import { useEffect, useMemo, useState } from 'react';
import { useHassSource } from './context';
import type { HassEntities, HassSource } from '../types';

type Connection = NonNullable<HassSource['connection']>;

/** One sample: epoch millis + numeric value. The shape ChartBlock plots. */
export interface HistoryPoint {
  t: number;
  v: number;
}

/** A time window, e.g. `{ value: 24, unit: 'h' }` or `{ value: 7, unit: 'd' }`. */
export interface HistoryWindow {
  value: number;
  unit: 'h' | 'd';
}

type Series = Record<string, HistoryPoint[]>;

function windowMs(w: HistoryWindow): number {
  const hour = 3_600_000;
  return w.unit === 'd' ? w.value * 24 * hour : w.value * hour;
}

/** Parse a (possibly unit-suffixed) HA state into a finite number, else null. */
function numericState(raw: string | undefined): number | null {
  if (raw == null) return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Deterministic hash → seeded pseudo-random in [0, 1). Keeps synthesized
 * series stable across renders for the same entity (no jitter on re-mount).
 */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4_294_967_296;
  };
}

function hashString(str: string): number {
  let h = 2_166_136_261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16_777_619);
  }
  return h >>> 0;
}

/**
 * A made-up past for one entity, ending at its value now. Only for the sample home, which
 * has no recorder; with a connection a missing past is shown as missing.
 */
function synthesize(entityId: string, current: number, win: HistoryWindow): HistoryPoint[] {
  const span = windowMs(win);
  const count = Math.max(2, Math.round(Math.min(win.value * (win.unit === 'd' ? 24 : 12), 240)));
  const now = Date.now();
  const start = now - span;
  const step = span / Math.max(1, count - 1);
  const rand = seeded(hashString(entityId));

  // Random-walk backwards from `current` so the final point matches live state.
  const scale = (Math.abs(current) || 1) * 0.12 + 0.5;
  const vals: number[] = new Array(count);
  vals[count - 1] = current;
  for (let i = count - 2; i >= 0; i--) {
    vals[i] = vals[i + 1] + (rand() - 0.5) * scale;
  }
  const floor = current >= 0 ? 0 : -Infinity; // a walk must not take power or humidity below nothing
  return vals.map((v, i) => ({ t: Math.round(start + i * step), v: Math.round(Math.max(floor, v) * 100) / 100 }));
}

interface HistoryRow {
  s?: string;
  state?: string;
  lu?: number;
  last_updated?: string | number;
}
type HistoryResponse = Record<string, HistoryRow[] | undefined>;

/** Coerce one HA history row into a point, or null when the value isn't numeric. */
function rowToPoint(row: HistoryRow): HistoryPoint | null {
  const v = numericState(row.s ?? row.state);
  if (v == null) return null;
  const luRaw = row.lu ?? row.last_updated;
  let t: number;
  if (typeof luRaw === 'number') t = luRaw < 1e12 ? luRaw * 1000 : luRaw;
  else if (typeof luRaw === 'string') t = Date.parse(luRaw);
  else return null;
  if (!Number.isFinite(t)) return null;
  return { t, v };
}

function signatureOf(states: HassEntities, ids: string[]): string {
  return ids.map((id) => states[id]?.state ?? '').join('|');
}

/**
 * One string for the values of a few entities. It changes only when one of them does.
 */
function useTrackedSignature(source: HassSource, ids: string[]): string {
  const idsKey = ids.join(',');
  const [sig, setSig] = useState(() => signatureOf(source.getStates(), ids));
  useEffect(() => {
    setSig(signatureOf(source.getStates(), ids));
    return source.subscribe(() => {
      const next = signatureOf(source.getStates(), ids);
      setSig((prev) => (prev === next ? prev : next));
    });
  }, [source, idsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return sig;
}

interface StatRow { start: number | string; mean?: number | null; state?: number | null }

/** Hourly averages, kept for years. The detailed history goes back about ten days. */
const LONG = 7 * 24 * 3_600_000;

async function load(conn: Connection, ids: string[], span: number): Promise<Series> {
  const end = Date.now();
  const start_time = new Date(end - span).toISOString();
  const end_time = new Date(end).toISOString();
  const out: Series = {};
  if (span >= LONG) {
    const stats = await conn.sendMessagePromise<Record<string, StatRow[] | undefined>>({
      type: 'recorder/statistics_during_period', start_time, end_time, statistic_ids: ids, period: 'hour', types: ['mean', 'state'],
    }).catch(() => ({} as Record<string, StatRow[] | undefined>)); // no recorder, or an old one: use the history below
    for (const id of ids) {
      const pts = (stats[id] ?? []).flatMap((r) => {
        const v = r.mean ?? r.state;
        const t = typeof r.start === 'number' ? (r.start < 1e12 ? r.start * 1000 : r.start) : Date.parse(r.start);
        return v == null || !Number.isFinite(t) ? [] : [{ t, v }];
      });
      if (pts.length) out[id] = pts;
    }
  }
  const rest = ids.filter((id) => !out[id]);
  if (rest.length) {
    const rows = await conn.sendMessagePromise<HistoryResponse>({
      type: 'history/history_during_period', start_time, end_time, entity_ids: rest,
      minimal_response: true, no_attributes: true, significant_changes_only: false,
    });
    for (const id of rest) {
      const pts = (rows?.[id] ?? []).map(rowToPoint).filter((p) => p !== null);
      if (pts.length) out[id] = pts;
    }
  }
  return out;
}

const NOTHING: Series = {};

/**
 * The past of a few entities: from Home Assistant when connected, made up for the sample
 * home. `ready` is false until the first answer, so a page can tell "loading" from "none".
 * Asks again when the entities, the window or `again` change; until then the last answer stays.
 */
export function useHistoryFeed(entities: string[], window: HistoryWindow, again = 0): { data: Series; ready: boolean } {
  const source = useHassSource();
  const idsKey = entities.filter(Boolean).join(',');
  const ids = useMemo(() => (idsKey ? idsKey.split(',') : []), [idsKey]);
  const span = windowMs(window);
  const conn = source.connection;
  const [got, setGot] = useState<{ key: string; data: Series }>({ key: '', data: NOTHING });
  const key = `${idsKey}|${span}`;

  useEffect(() => {
    if (!conn || !ids.length) return;
    let live = true;
    const done = (data: Series) => { if (live) setGot({ key, data }); };
    // A failed refresh leaves the last answer on screen.
    load(conn, ids, span).then(done, () => { if (live) setGot((g) => (g.key === key ? g : { key, data: NOTHING })); });
    return () => { live = false; };
  }, [conn, ids, span, key, again]);

  const sig = useTrackedSignature(source, conn ? NONE : ids);
  const sample = useMemo(() => {
    if (conn) return NOTHING;
    const states = source.getStates();
    const out: Series = {};
    for (const id of ids) {
      const now = numericState(states[id]?.state);
      if (now != null) out[id] = synthesize(id, now, window);
    }
    return out;
  }, [conn, source, ids, sig, span]); // eslint-disable-line react-hooks/exhaustive-deps

  return conn ? { data: ids.length ? got.data : NOTHING, ready: !ids.length || got.key === key } : { data: sample, ready: true };
}
const NONE: string[] = [];

/** Counts up every `minutes` while the page is on screen, to ask for the newest history. */
export function useEvery(minutes: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = globalThis.setInterval(() => { if (document.visibilityState === 'visible') setN((x) => x + 1); }, minutes * 60_000);
    return () => globalThis.clearInterval(t);
  }, [minutes]);
  return n;
}

/** History for the small lines in lists. A tablet on a wall keeps them up to date. */
export const useHistory = (entities: string[], window: HistoryWindow): Series => useHistoryFeed(entities, window, useEvery(10)).data;
