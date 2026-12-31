// Power over time as energy, and where it came from.

import { evenly } from '../components/chartData';
import type { Sample } from './record';

export interface Roles { solar?: string; load?: string; grid?: string; battery?: string; gridSign?: 1 | -1; batterySign?: 1 | -1 }

/** A few minutes, in kW. What the home used is split by where it came from, and always adds up. */
export interface Step { t: number; ms: number; solar: number | null; home: number | null; sun: number; battery: number; grid: number }

/**
 * The home uses its own sun first, then the battery; the grid is the rest. Without a meter for the
 * home it uses whatever comes in and does not go out again. Signs follow Tesla: a grid above zero
 * is buying, a battery above zero is feeding the home.
 */
export function stepsOf(data: Record<string, Sample[]>, r: Roles, kwOf: (id: string) => number, from: number, to: number, step: number): Step[] {
  const line = (id: string | undefined, sign = 1) => (id && data[id]?.length ? evenly(data[id], from, to, step).map((p) => (p.v === null ? null : p.v * kwOf(id) * sign)) : null);
  const solar = line(r.solar), load = line(r.load), grid = line(r.grid, r.gridSign), battery = line(r.battery, r.batterySign);
  const out: Step[] = [];
  for (let t = from, i = 0; t < to; t += step, i++) {
    const made = solar?.[i] == null ? null : Math.max(0, solar[i]!);
    const in_ = grid?.[i] ?? null;
    const bat = battery?.[i] ?? null;
    const home = r.load ? load?.[i] ?? null : in_ === null ? null : Math.max(0, (made ?? 0) + in_ + (bat ?? 0));
    const used = Math.max(0, home ?? 0);
    const sun = Math.min(used, made ?? 0);
    const left = used - sun;
    // A battery that fell silent gave what the grid did not.
    const gave = !r.battery ? 0 : Math.min(left, Math.max(0, bat ?? (in_ === null ? 0 : left - Math.max(0, in_))));
    out.push({ t, ms: Math.min(step, to - t), solar: made, home: home === null ? null : used, sun, battery: gave, grid: left - gave });
  }
  return out;
}

export interface Total {
  made: number; used: number; sun: number; battery: number; grid: number;
  /** How much of the time the home's meter reported, 0 to 1. */
  known: number;
}

/** kWh. */
export function totalOf(steps: Step[]): Total {
  const o: Total = { made: 0, used: 0, sun: 0, battery: 0, grid: 0, known: 0 };
  let ms = 0;
  for (const s of steps) {
    const h = s.ms / 3_600_000;
    ms += s.ms;
    if (s.home !== null) o.known += s.ms;
    o.made += (s.solar ?? 0) * h;
    o.used += (s.home ?? 0) * h;
    o.sun += s.sun * h; o.battery += s.battery * h; o.grid += s.grid * h;
  }
  o.known = ms ? o.known / ms : 0;
  return o;
}

/** What was the home's own, 0 to 100. Never 100 when the grid helped, never 0 when it did not do all. */
export function ownShare(t: Total): number {
  const own = t.sun + t.battery;
  const p = t.used > 0 ? Math.round((own / t.used) * 100) : 0;
  return p === 100 && t.grid >= 0.05 ? 99 : p === 0 && own >= 0.05 ? 1 : p;
}

/** kWh of one meter; what flows the other way is left out. */
export function energyIn(points: Sample[] | undefined, from: number, to: number, perHour: number): number {
  if (!points?.length) return 0;
  const step = 5 * 60_000;
  return evenly(points, from, to, step).reduce((n, p) => n + Math.max(0, p.v ?? 0) * (Math.min(step, to - p.t) / 3_600_000), 0) * perHour;
}

/** One decimal, and none for numbers nobody reads that closely. */
export const kwh = (n: number): string => (n >= 100 ? Math.round(n).toLocaleString() : (n < 0.05 ? 0 : n).toFixed(1));
