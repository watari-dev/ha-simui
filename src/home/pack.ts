import type { HomeRoom, Line } from './model';
import { TABS } from './model';

/** Lines that take room on a page whatever their state: used to size cards, so they don't jump about. */
export function steadyLines(room: HomeRoom, tab: string | null): Line[] {
  const lines = room.lines.filter((l) => !room.hiddenLines.includes(l.key));
  if (tab) return lines.filter((l) => TABS[tab]?.includes(l.kind));
  let speaker = false;
  return lines.filter((l) => {
    if (l.quiet || l.kind === 'contact' || l.kind === 'camera') return false;
    if (l.kind !== 'media') return true;
    const first = !speaker;
    speaker = true;
    return first;
  });
}

/** One camera picture sits on top of the card, on Home only. */
const hasPicture = (room: HomeRoom, tab: string | null) => !tab && room.cameras.some((c) => !c.hidden);

const FITS_SMALL = new Set(['light', 'cover', 'garage', 'fan', 'media', 'contact']);

/** Two rooms with little in them share one row. */
export function isSmall(room: HomeRoom, tab: string | null): boolean {
  const l = steadyLines(room, tab);
  return !hasPicture(room, tab) && l.length <= 2 && l.every((x) => FITS_SMALL.has(x.kind));
}

export type Unit = HomeRoom[]; // one room, or two small ones side by side

export function toUnits(rooms: HomeRoom[], tab: string | null): Unit[] {
  const units: Unit[] = [];
  let waiting: Unit | null = null;
  for (const r of rooms) {
    if (!isSmall(r, tab)) { units.push([r]); continue; }
    if (waiting) { waiting.push(r); waiting = null; } else { waiting = [r]; units.push(waiting); }
  }
  return units;
}

const height = (u: Unit, tab: string | null) => {
  const n = Math.max(...u.map((r) => Math.min(tab ? 99 : 7, steadyLines(r, tab).length)), 1);
  return 78 + n * (u.length > 1 ? 80 : 58) + (hasPicture(u[0], tab) ? 230 : 0);
};

/** Fill the shortest column next, keeping the rooms in order. */
export function toColumns(units: Unit[], count: number, tab: string | null): Unit[][] {
  const cols = Array.from({ length: Math.max(1, count) }, () => ({ h: 0, units: [] as Unit[] }));
  for (const u of units) {
    const c = cols.reduce((a, b) => (b.h < a.h - 8 ? b : a));
    c.units.push(u);
    c.h += height(u, tab);
  }
  return cols.map((c) => c.units);
}
