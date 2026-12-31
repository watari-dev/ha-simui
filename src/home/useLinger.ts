import { useEffect, useRef, useState } from 'react';

/** A room that has just gone dark, or a door just locked, stays a while: a line must not vanish from under a finger. */
const LINGER = 60_000;

/**
 * Which lines of `all` to show, as their places in it: the ones named now, and for a minute the
 * ones that were. `said` is "place:rank" for each, such as "3:0,5:2". A lower rank comes first.
 * With more than `most` of them, the ones that only linger make way.
 */
export function useLinger(said: string, all: unknown, most: number): number[] {
  const seen = useRef<{ of: unknown; at: Map<number, { rank: number; until: number }> }>({ of: all, at: new Map() });
  const [, tick] = useState(0);
  // Another home, or a changed one: the places mean something else now.
  if (seen.current.of !== all) seen.current = { of: all, at: new Map() };
  const { at } = seen.current;
  const now = Date.now();
  const on = new Set<number>();
  for (const part of said ? said.split(',') : []) {
    const [place, rank] = part.split(':').map(Number);
    on.add(place);
    at.set(place, { rank, until: Infinity });
  }
  for (const [place, x] of at) {
    if (on.has(place)) continue;
    if (x.until === Infinity) x.until = now + LINGER;
    else if (x.until <= now) at.delete(place);
  }
  useEffect(() => {
    const t = window.setTimeout(() => tick((n) => n + 1), LINGER + 100);
    return () => window.clearTimeout(t);
  }, [said]);
  const lines = [...at].sort((a, b) => a[1].rank - b[1].rank || a[0] - b[0]).map(([place]) => place);
  for (let i = lines.length - 1; i >= 0 && lines.length > most; i--) if (!on.has(lines[i])) lines.splice(i, 1);
  return lines;
}
