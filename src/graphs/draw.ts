// Lines and labels for the graphs.

type Point = [x: number, y: number];

/** A smooth line through the points that never goes above or below them, broken where there is nothing. */
export function curve(points: (Point | null)[]): { d: string; from: number; to: number }[] {
  const runs: Point[][] = [[]];
  for (const p of points) { if (p) runs[runs.length - 1].push(p); else if (runs[runs.length - 1].length) runs.push([]); }
  return runs.filter((r) => r.length > 1).map((p) => ({ d: through(p), from: p[0][0], to: p[p.length - 1][0] }));
}

const f = (n: number) => n.toFixed(1);

function through(p: Point[]): string {
  const n = p.length;
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  const m = p.map((_, i) => {
    if (!i) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1], b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let d = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1];
    const k = (x1 - x0) / 3;
    d += `C${f(x0 + k)},${f(y0 + m[i] * k)} ${f(x1 - k)},${f(y1 - m[i + 1] * k)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

/** Round steps from zero up: at most four lines above it, so the graph stays quiet. */
export function ticks(max: number): number[] {
  if (!(max > 0)) return [0];
  const unit = 10 ** Math.floor(Math.log10(max));
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 5].map((n) => n * unit).find((s) => max / s < 4.05) ?? 10 * unit;
  return Array.from({ length: Math.floor(max / step + 0.02) + 1 }, (_, i) => Number((i * step).toPrecision(6)));
}

const times = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const hours = new Intl.DateTimeFormat([], { hour: 'numeric' });
const days = new Intl.DateTimeFormat([], { weekday: 'short' });
const longDays = new Intl.DateTimeFormat([], { weekday: 'long' });
const dates = new Intl.DateTimeFormat([], { day: 'numeric', month: 'short' });
/** Six, noon, six and midnight, where they fall in a stretch that ends now. `at` runs from 0 to 1. */
export function quarters(from: number, to: number): { at: number; word: string }[] {
  const d = new Date(from);
  return [6, 12, 18, 24, 30, 36, 42, 48].map((h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime())
    .map((t) => ({ at: (t - from) / (to - from), word: hourOf(t) })).filter((q) => q.at > 0.05 && q.at < 0.86);
}

/** Midnight reads "24" or "0" in some languages; "00:00" is always clear. */
const by24 = !new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions().hour12;

export const clock = (t: number): string => times.format(t);
export const hourOf = (t: number): string => (by24 ? times.format(t) : hours.format(t));
export const dayOf = (t: number): string => days.format(t);
export const longDayOf = (t: number): string => longDays.format(t);
export const dateOf = (t: number): string => dates.format(t);
