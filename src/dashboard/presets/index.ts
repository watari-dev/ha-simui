// Preset gallery (PRESETS.md) — onboarding = pick a preset, it lays out *your*
// real devices, you edit. Each preset is a PURE builder: it inspects the live
// states (+ optional area registry) and composes an ordered list of Blocks
// (FRAMEWORK.md) plus an optional StatusStrip. No hooks, no subscriptions — the
// output is plain data the surface renderer subscribes to per-entity.
//
// > Degradation is part of every spec (PRESETS.md). A builder must look right at
// > 3 entities or 280: it prefers group/aggregate entities, auto-detects which
// > integrations/domains exist, and includes only the blocks that have content.
import type { Block, Condition, ListSource, Matcher } from '../types';
import type { ColorToken, HassAction, TileFeature } from '../../widgets/tileContract';
import type { HassEntities, HassEntity } from '../../types';
import type { AreaMap, RegistryMeta } from '../areas';
import { isPrimaryEntity } from '../areas';
import { leavesOf } from '../../home/curate';
import { byText, domainOf, friendly } from '../../util';

import { buildLights } from './lights';
import { buildMedia } from './media';
import { buildClimate } from './climate';
import { buildSensors } from './sensors';
import { buildPower } from './power';
import { buildSecurity } from './security';
import { buildServer } from './server';

// ── Gallery descriptors ──────────────────────────────────────────────────────
// These describe the *category surfaces* the gallery produces. They are not part
// of the persisted DashboardConfig (that's room-shaped); a surface is rendered
// directly, or its `blocks` are dropped into a Room when the user "saves" it.

/** entityId → its area + floor (FRAMEWORK.md §8). Re-exported from the resolver. */
export type { AreaMap, RegistryMeta } from '../areas';
/** The shared curation gate (TODO Tier A) — re-exported so builders can curate directly. */
export { isPrimaryEntity, isPrimary } from '../areas';

/** A sensor somebody made out of others: "All windows". */
export const isSum = (e: HassEntity): boolean => Array.isArray(e.attributes.entity_id) && e.attributes.entity_id.length > 1;

/** One pill in a surface's top chrome (FRAMEWORK.md §6). Pure data; the strip renderer owns subscriptions. */
export type StripPill =
  | { kind: 'count'; icon: string; label: string; source: ListSource; accent?: ColorToken; path?: string; zeroText?: string }
  | { kind: 'nav'; icon: string; label: string; path: string; accent?: ColorToken }
  | { kind: 'action'; icon: string; label: string; action: HassAction; accent?: ColorToken }
  | { kind: 'conditional'; icon: string; label: string; visibleWhen: Condition; accent?: ColorToken }
  | { kind: 'status'; entityId: string; stateContent?: string[] }
  | { kind: 'select'; entityId: string; name?: string };

/** A composed surface: top chrome + an ordered list of blocks. */
export interface Surface {
  statusStrip?: StripPill[];
  blocks: Block[];
}

/** Everything a builder needs. `areas` and `registry` are optional (mock/dev has none). */
export interface PresetContext {
  states: HassEntities;
  /** Whether a script needs to be told something before it can run. */
  asks?: (scriptId: string) => boolean;
  areas?: AreaMap;
  /**
   * Per-entity registry curation metadata (TODO Tier A). When present, the shared
   * scan helpers (`ofDomain`, `resolveSource`) exclude diagnostic/config/hidden/
   * disabled entities in addition to the always-on entity_id pattern filter. When
   * absent (dev/mock), only the pattern filter runs — surfaces never blank out.
   */
  registry?: RegistryMeta;
}

/** One entry in the gallery. `build` is pure and total — it always returns a Surface (possibly sparse). */
export interface Preset {
  id: string;
  name: string;
  description: string;
  /** Categorical accent for the launcher tile / nav pill (FRAMEWORK.md §7). */
  accent?: ColorToken;
  build: (ctx: PresetContext) => Surface;
}

// ── The registry ─────────────────────────────────────────────────────────────

export const PRESETS: Preset[] = [
  {
    id: 'lights',
    name: 'Lights',
    description: 'Every light, room by room, with a slider each.',
    accent: 'warm',
    build: buildLights,
  },
  {
    id: 'media',
    name: 'Media',
    description: 'What is playing now, then every other speaker and screen.',
    accent: 'violet',
    build: buildMedia,
  },
  {
    id: 'climate',
    name: 'Climate',
    description: 'Heating and cooling in each room, and how warm it has been.',
    accent: 'cool',
    build: buildClimate,
  },
  {
    id: 'sensors',
    name: 'Sensors',
    description: 'What needs a look first, then every reading, room by room.',
    accent: 'up',
    build: buildSensors,
  },
  {
    id: 'power',
    name: 'Energy',
    description: 'Where power comes from, what is using it, and the day so far.',
    accent: 'warn',
    build: buildPower,
  },
  {
    id: 'security',
    name: 'Security',
    description: 'What is open or unlocked, the alarm, then every lock, door and window.',
    accent: 'green',
    build: buildSecurity,
  },
  {
    id: 'server',
    name: 'System',
    description: 'What is down and what has an update, then each server, its containers, storage and backups.',
    accent: 'up',
    build: buildServer,
  },
];

/** Look up a preset by id. */
export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

// ── Shared, pure helpers (used by every builder) ─────────────────────────────
// Kept here so the whole gallery shares one matcher/grouping/naming vocabulary
// and the file set stays to the manifest (index + one builder per page).

/** The same id each time a page is built, so nothing is drawn from scratch. `of` tells apart blocks with one role: a room, a device. */
export const blockId = (role: string, of = ''): string => `preset-${role}${of && `-${of.toLowerCase().replace(/\s+/g, '-')}`}`;

const globs = new Map<string, RegExp>();
/** Glob match where `*` is any run of chars; falls back to exact when no `*`. */
export function globMatch(pattern: string, value: string): boolean {
  if (!pattern.includes('*')) return pattern === value;
  let rx = globs.get(pattern);
  if (!rx) {
    rx = new RegExp('^' + pattern.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');
    globs.set(pattern, rx);
  }
  return rx.test(value);
}

function asArray<T>(v: T | T[] | undefined): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

/** Does an entity satisfy a single Matcher (fields AND within the matcher)? */
export function matches(e: HassEntity, m: Matcher, areaOf?: (id: string) => string | undefined): boolean {
  if (m.entityId && !globMatch(m.entityId, e.entity_id)) return false;
  if (m.domain && domainOf(e.entity_id) !== m.domain) return false;
  if (m.state) {
    const states = asArray(m.state);
    if (!states.includes(e.state)) return false;
  }
  if (m.name && !globMatch(m.name, friendly(e))) return false;
  if (m.area) {
    const a = areaOf?.(e.entity_id);
    if (a !== m.area) return false;
  }
  return true;
}

/**
 * Resolve a ListSource against states → entity ids (include OR, exclude after).
 * The curation gate runs first on every candidate (TODO Tier A): diagnostic/config/
 * hidden/disabled (when `meta` is supplied) and entity_id pattern noise (always)
 * are dropped before include/exclude, so no list ever surfaces noise. `meta` is
 * optional — without it only the pattern filter applies (dev/mock fallback).
 */
export function resolveSource(
  source: ListSource,
  states: HassEntities,
  areaOf?: (id: string) => string | undefined,
  meta?: RegistryMeta,
  /** From `candidatesOf`: the only entities whose state can matter. */
  among?: string[],
): string[] {
  if (among) {
    return among.filter((id) => {
      const e = states[id];
      return e && source.include.some((m) => matches(e, m, areaOf)) && !source.exclude?.some((m) => matches(e, m, areaOf));
    });
  }
  // A source may opt out of the gate when it *intends* to surface noise/maintenance
  // entities (e.g. the Server preset's update/attention lists). Default: gate on.
  const gate = !source.includeNoise;
  const out: string[] = [];
  for (const e of Object.values(states)) {
    if (gate && !isPrimaryEntity(e.entity_id, e, meta?.[e.entity_id])) continue;
    if (!source.include.some((m) => matches(e, m, areaOf))) continue;
    if (source.exclude?.some((m) => matches(e, m, areaOf))) continue;
    out.push(e.entity_id);
  }
  return out.sort();
}

/** Everything a source could ever list, whatever its state. Work it out when the entity set changes; `resolveSource` then looks only at these. */
export function candidatesOf(source: ListSource, states: HassEntities, areaOf?: (id: string) => string | undefined, meta?: RegistryMeta): string[] {
  const include = source.include.map(({ state: _any, ...rest }) => rest);
  return resolveSource({ ...source, include, exclude: source.exclude?.filter((m) => !m.state) }, states, areaOf, meta);
}

/**
 * All PRIMARY entities of a domain, friendly-name sorted. The curation gate (TODO
 * Tier A) excludes diagnostic/config/hidden/disabled (when `meta` is supplied) and
 * entity_id pattern noise (always), so every builder that scans by domain is noise-
 * free for free. `meta` is optional — without it only the pattern filter applies.
 */
export function ofDomain(states: HassEntities, domain: string, meta?: RegistryMeta): HassEntity[] {
  return Object.values(states)
    .filter((e) => domainOf(e.entity_id) === domain && isPrimaryEntity(e.entity_id, e, meta?.[e.entity_id]))
    .sort((a, b) => byText(friendly(a), friendly(b)));
}

/** Available (not unavailable/unknown) entities only — the common exclude. */
export function isLive(e: HassEntity): boolean {
  return e.state !== 'unavailable' && e.state !== 'unknown';
}

/**
 * Something Home Assistant still runs, offline for now or not. What a page is built from must
 * not hang on that: solar panels say nothing at night. `restored` is a device that is gone.
 */
export const isHere = (e: HassEntity): boolean => !e.attributes.restored;

/** Numeric sensors only (have a unit) — the chartable/sparkline set. */
export function isNumericSensor(e: HassEntity): boolean {
  return domainOf(e.entity_id) === 'sensor' && e.attributes.unit_of_measurement != null && isHere(e);
}

/** What to count: a group stands for bulbs that are counted themselves. */
export function countable(ids: string[], states: HassEntities): string[] {
  const all = new Set(ids);
  return ids.filter((id) => !states[id]?.attributes.is_hue_group && !leavesOf(id, states).some((x) => x !== id && all.has(x)));
}

// ── Naming: heading carries the noun, the tile carries the leaf (FRAMEWORK.md §1/§8)
// Strip a leading area/group prefix from a friendly name so the tile shows the leaf.
export function leafName(e: HassEntity, prefix?: string): string {
  let n = friendly(e);
  if (prefix) {
    const lower = n.toLowerCase();
    const p = prefix.toLowerCase();
    if (lower.startsWith(p + ' ')) n = n.slice(prefix.length + 1);
    else if (lower.startsWith(p)) n = n.slice(prefix.length);
  }
  return n.trim() || friendly(e);
}

// ── Area assignment (real registry preferred; name-heuristic fallback) ───────
const ROOM_KEYWORDS: Array<[string, string]> = [
  ['living', 'Living Room'], ['lounge', 'Living Room'], ['kitchen', 'Kitchen'],
  ['bedroom', 'Bedroom'], ['bed_', 'Bedroom'], ['master', 'Bedroom'],
  ['office', 'Office'], ['study', 'Office'], ['bath', 'Bathroom'], ['ensuite', 'Bathroom'],
  ['hall', 'Hallway'], ['entry', 'Entryway'], ['garage', 'Garage'], ['laundry', 'Laundry'],
  ['dining', 'Dining'], ['outside', 'Outdoor'], ['outdoor', 'Outdoor'], ['garden', 'Garden'],
  ['backyard', 'Outdoor'], ['patio', 'Outdoor'], ['porch', 'Outdoor'],
];

/**
 * Resolve a room/area label for an entity. Prefers a real area registry when
 * one was supplied (`areas` + an `area_id` attribute), else a name heuristic.
 */
function roomLabelOf(e: HassEntity, areas?: AreaMap): string {
  // The resolved registry is keyed by ENTITY id (HA does not put area_id in state).
  const reg = areas?.[e.entity_id];
  if (reg) return reg.areaName;
  const hay = `${e.entity_id} ${friendly(e)}`.toLowerCase();
  for (const [kw, name] of ROOM_KEYWORDS) if (hay.includes(kw)) return name;
  return 'Home';
}

/** Group a set of entities into rooms, preserving a sensible room order. */
export function groupByRoom(entities: HassEntity[], areas?: AreaMap): Array<[string, HassEntity[]]> {
  const ROOM_ORDER = [
    'Living Room', 'Kitchen', 'Dining', 'Bedroom', 'Office', 'Bathroom', 'Hallway',
    'Entryway', 'Laundry', 'Garage', 'Outdoor', 'Garden', 'Home',
  ];
  const byRoom = new Map<string, HassEntity[]>();
  for (const e of entities) {
    const room = roomLabelOf(e, areas);
    let arr = byRoom.get(room);
    if (!arr) { arr = []; byRoom.set(room, arr); }
    arr.push(e);
  }
  return [...byRoom.entries()].sort((a, b) => {
    const ia = ROOM_ORDER.indexOf(a[0]);
    const ib = ROOM_ORDER.indexOf(b[0]);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0]);
  });
}

export type { Block, ListSource, Matcher, Condition };
export type { ColorToken, HassAction, TileFeature };
