import { memo, useMemo } from 'react';
import type { HistoryPoint } from '../hass/history';

/** Lowest and highest of each slice: a small picture needs no more points than that. */
export function thin(points: HistoryPoint[], slices: number): number[] {
  if (points.length <= slices * 2) return points.map((p) => p.v);
  const out: number[] = [];
  for (let s = 0; s < slices; s++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = Math.floor((s * points.length) / slices), end = Math.floor(((s + 1) * points.length) / slices); i < end; i++) {
      const v = points[i].v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    out.push(lo, hi);
  }
  return out;
}

/** A small line of the last day, scaled to its own lowest and highest value. */
export const Spark = memo(function Spark({ points, width, height, area, className = 'simui-spark' }: {
  points: HistoryPoint[]; width: number; height: number; area?: boolean; className?: string;
}) {
  const line = useMemo(() => {
    const values = thin(points, Math.round(width / 4));
    if (values.length < 2) return '';
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
    const x = width / (values.length - 1);
    const y = height / (hi - lo + pad * 2);
    return values.map((v, i) => `${(i * x).toFixed(1)},${(height - (v - lo + pad) * y).toFixed(1)}`).join(' ');
  }, [points, width, height]);
  if (!line) return null;
  return (
    <svg className={className} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
      {area && <polygon points={`0,${height} ${line} ${width},${height}`} fill="currentColor" opacity="0.12" />}
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
});

/** Smallest change in a day worth drawing. Anything flatter is noise. */
const WORTH: Record<string, number> = { temperature: 1.5, humidity: 8, carbon_dioxide: 150, pm25: 8, pm10: 10, power: 60 };

export const drawable = (deviceClass: unknown): boolean => String(deviceClass) in WORTH;

export function saysSomething(points: HistoryPoint[] | undefined, deviceClass: unknown, unit: unknown): boolean {
  if (!points || points.length < 4) return false;
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; }
  const worth = WORTH[String(deviceClass)] ?? 0;
  return hi - lo > (unit === 'kW' ? worth / 1000 : worth);
}
