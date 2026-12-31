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

/** About how tall a room's card is, heading included. */
export const cardHeight = (r: HomeRoom, tab: string | null) =>
  78 + Math.max(1, Math.min(tab ? 99 : 7, steadyLines(r, tab).length)) * 58 + (hasPicture(r, tab) ? 230 : 0);

/** Fill the shortest column next, keeping the rooms in order. */
export function toColumns(rooms: HomeRoom[], count: number, tab: string | null): HomeRoom[][] {
  const cols = Array.from({ length: Math.max(1, count) }, () => ({ h: 0, rooms: [] as HomeRoom[] }));
  for (const r of rooms) {
    const c = cols.reduce((a, b) => (b.h < a.h - 8 ? b : a));
    c.rooms.push(r);
    c.h += cardHeight(r, tab);
  }
  return cols.map((c) => c.rooms);
}

/**
 * How many cards of each column start above `fold`, for floors that share rows of `count` columns.
 * Guessed from the lines, so nothing has to be measured. The page above the floors is left out, so it is
 * rather one card too many than one too few.
 */
export function aboveFold(floors: { span: number; columns: HomeRoom[][] }[], count: number, fold: number, tab: string | null): number[][] {
  let [top, used, tallest] = [0, 0, 0];
  return floors.map(({ span, columns }) => {
    if (used + span > count) { top += tallest; used = 0; tallest = 0; }
    used += span;
    return columns.map((rooms) => {
      let [y, n] = [top, 0];
      for (const r of rooms) { if (y < fold) n++; y += cardHeight(r, tab); }
      tallest = Math.max(tallest, y - top + 34);
      return n;
    });
  });
}
