/**
 * Even steps in time. Home Assistant records a value when it changes, and the chart gives
 * every sample the same width, so without this a busy minute is drawn wider than a quiet hour.
 * Each step is the average over its time; `null` means nothing was known. A point that is `null`
 * is where the reading fell silent.
 */
export function evenly(points: { t: number; v: number | null }[], from: number, to: number, step: number): { t: number; v: number | null }[] {
  const sorted = points.every((p, i) => !i || points[i - 1].t <= p.t) ? points : [...points].sort((a, b) => a.t - b.t);
  const out: { t: number; v: number | null }[] = [];
  let i = 0;
  let held: number | null = null;
  for (let t = from; t < to; t += step) {
    const end = Math.min(t + step, to);
    let at = t, sum = 0, known = 0;
    while (i < sorted.length && sorted[i].t < end) {
      const p = sorted[i++];
      if (p.t > at) {
        if (held !== null) { sum += held * (p.t - at); known += p.t - at; }
        at = p.t;
      }
      held = p.v;
    }
    if (held !== null) { sum += held * (end - at); known += end - at; }
    out.push({ t, v: known ? sum / known : null });
  }
  return out;
}

/** Power over time is energy. Watt or kilowatt samples in, kWh out; what flows the other way is left out. */
export function energyOf(steps: { t: number; v: number | null }[], step: number, perKw: number): number {
  return steps.reduce((sum, s) => sum + Math.max(0, s.v ?? 0), 0) * (step / 3_600_000) / perKw;
}

const trim = (n: number, digits: number) => {
  const s = n.toFixed(digits);
  return digits ? s.replace(/\.?0+$/, '') : s;
};

/** Power in as many digits as a person needs: 340 W reads "0.34 kW", 5300 W "5.3 kW". */
export const kw = (n: number): string => trim(n, Math.abs(n) < 1 ? 2 : Math.abs(n) < 100 ? 1 : 0);

/** A label on the scale: as many digits as the size of the numbers asks for. */
export function onScale(n: number, reach: number): string {
  const s = trim(n, reach < 2 ? 2 : reach < 20 ? 1 : 0);
  return s === '-0' ? '0' : s;
}
