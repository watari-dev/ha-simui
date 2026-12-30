// Two devices changed the home at the same time. What was changed here goes on top of what
// the other one saved; everything else is taken from there.

import type { DashboardConfig, Room } from './types';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Field by field: ours where we changed it since `base`, theirs everywhere else. */
function mix<T extends object>(base: T | undefined, ours: T, theirs: T): T {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
    const key = k as keyof T;
    const v = same(ours[key], base?.[key]) ? theirs[key] : ours[key];
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

/** The same room on both: a home nobody saved yet has other ids on each device. */
const keyOf = (r: Room) => r.areaId ?? `name:${r.name.toLowerCase()}`;
const byKey = (rooms: Room[]) => new Map(rooms.map((r) => [keyOf(r), r]));

export function merge(base: DashboardConfig | null, ours: DashboardConfig, theirs: DashboardConfig): DashboardConfig {
  const was = byKey(base?.rooms ?? []);
  const mine = byKey(ours.rooms);
  const other = byKey(theirs.rooms);
  const moved = !same([...was.keys()], [...mine.keys()]);
  const order = new Set(moved ? [...mine.keys(), ...other.keys()] : [...other.keys(), ...mine.keys()]);
  const rooms = [...order].map((k) => {
    const [o, t] = [mine.get(k), other.get(k)];
    return o && t ? { ...mix(was.get(k), o, t), id: t.id } : (o ?? t)!;
  });
  return { ...mix(base ?? undefined, ours, theirs), rooms, overrides: mix(base?.overrides, ours.overrides ?? {}, theirs.overrides ?? {}) };
}
