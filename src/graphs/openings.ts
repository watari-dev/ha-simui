import type { Change } from './record';

export interface Lane {
  /** When it stood open. */
  parts: { from: number; to: number }[];
  /** How often it was opened; one that was open all along was opened before. */
  times: number;
  ms: number;
  /** It reported the whole time, so "stayed shut" is true and not a guess. */
  known: boolean;
}

const SILENT = new Set(['unavailable', 'unknown', '']);
/** Restarts and dropped radios: shorter silences than this do not count. */
const FORGIVE = 15 * 60_000;

/** One door from what its sensors said. With two sensors it is open when either says so. */
export function laneOf(sensors: Change[][], from: number, to: number, isOpen: (state: string) => boolean): Lane {
  const parts: { from: number; to: number; began: boolean }[] = [];
  let quietest = Infinity;
  for (const changes of sensors) {
    let silent = 0, at = from, was: boolean | null = null, open: { from: number; to: number; began: boolean } | null = null;
    let now: boolean | null = null; // open, shut, or silent
    const until = (t: number) => {
      if (now === null) silent += t - at;
      if (open) open.to = t;
      at = t;
    };
    for (const c of changes) {
      until(Math.min(to, Math.max(from, c.t)));
      const next = SILENT.has(c.state) ? null : isOpen(c.state);
      if (next === now) continue;
      open = null;
      // Open, silent, open again is one opening.
      if (next) { open = { from: at, to: at, began: was === false && c.t > from }; parts.push(open); }
      if (next !== null) was = next;
      now = next;
    }
    until(to);
    quietest = Math.min(quietest, silent);
  }
  const merged: typeof parts = [];
  for (const p of parts.sort((a, b) => a.from - b.from)) {
    const last = merged[merged.length - 1];
    if (last && p.from <= last.to) last.to = Math.max(last.to, p.to);
    else merged.push({ ...p });
  }
  return {
    parts: merged.map((p) => ({ from: p.from, to: p.to })),
    times: merged.filter((p) => p.began).length,
    ms: merged.reduce((n, p) => n + p.to - p.from, 0),
    known: quietest <= FORGIVE,
  };
}

/** "14 min", "5 h", "11 h" */
export function howLong(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${m < 600 && m % 60 >= 6 ? (m / 60).toFixed(1).replace(/\.0$/, '') : Math.round(m / 60)} h`;
}

export const timesWord = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? n} times`);
