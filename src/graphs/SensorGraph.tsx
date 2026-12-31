import { useCallback, useMemo, useState } from 'react';
import type { HassEntity } from '../types';
import { evenly } from '../components/chartData';
import { reading, withUnit } from '../dashboard/detail/words';
import { clock, curve, dateOf, dayOf, hourOf } from './draw';
import { Plot, Ranges, Waiting, type Said } from './Plot';
import { midnight, useNow, useNumbers, type Sample } from './record';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const HEIGHT = 190;
const FLOOR = HEIGHT - 24;
type Range = 'day' | 'week' | 'month';
const RANGES: [Range, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month']];
const BEFORE: Record<Range, string> = { day: 'yesterday', week: 'the week before', month: 'the month before' };

const mean = (steps: { v: number | null }[]) => {
  const known = steps.flatMap((s) => (s.v === null ? [] : [s.v]));
  return known.length > steps.length / 2 ? known.reduce((a, b) => a + b, 0) / known.length : null;
};

/** One reading over time, against the day, week or month before it. */
export function SensorGraph({ e, now, unit }: { e: HassEntity; /** For a device that measures beside its state: only its day is kept. */ now?: number; unit?: string }) {
  const [range, setRange] = useState<Range>('day');
  return (
    <div className="sg-sensor">
      <Line key={range} e={e} range={range} live={now} unitOf={unit} pick={now === undefined && <Ranges value={range} options={RANGES} onPick={setRange} />} />
    </div>
  );
}

function Line({ e, range, pick, live = e.state.trim() === '' ? NaN : Number(e.state), unitOf = e.attributes.unit_of_measurement as string }: { e: HassEntity; range: Range; pick: React.ReactNode; live?: number; unitOf?: string }) {
  const now = useNow(range === 'day' ? 5 : 30);
  // Every temperature here is in the home's own unit: the letter adds nothing.
  const unit = String(unitOf ?? '').replace(/^°[CF]$/, '°');
  // A meter that only counts up is higher every day: comparing it says nothing.
  const counts = /^total/.test(String(e.attributes.state_class ?? ''));
  const days = { day: 1, week: 7, month: 30 }[range];
  const step = { day: 10 * MIN, week: HOUR, month: DAY }[range];
  // A day is drawn from midnight to midnight. The rest ends with the hours we are in, so stops fall on whole hours.
  const end = range === 'day' ? midnight(now, -1) : midnight(now) + Math.ceil((now - midnight(now)) / step) * step;
  const from = range === 'day' ? midnight(now) : end - days * DAY;
  const back = range === 'day' ? midnight(now, 1) : from - days * DAY;
  const ids = useMemo(() => [e.entity_id], [e.entity_id]);
  const { data, ready } = useNumbers(ids, back, now, range === 'day' ? 'fine' : 'hourly');

  const { mine, past, ends, band } = useMemo(() => {
    const all = data[e.entity_id] ?? [];
    const mine = all.length ? evenly(all, from, now, step) : [];
    return {
      mine,
      // A month of days and nights is a zigzag. One point a day, and how low and high that day went.
      band: range === 'month' ? mine.map((s) => extremes(all, s.t, Math.min(now, s.t + step))) : [],
      past: all.length && !counts ? evenly(all, back, from, step) : [],
      ends: extremes(all, from, now),
    };
  }, [data, e.entity_id, from, now, step, back, counts, range]);
  const some = mine.some((s) => s.v !== null);
  const before = past.some((s) => s.v !== null);

  const scale = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (const s of [...mine, ...past]) if (s.v !== null) { lo = Math.min(lo, s.v); hi = Math.max(hi, s.v); }
    for (const b of band) if (b) { lo = Math.min(lo, b.low.v); hi = Math.max(hi, b.high.v); }
    // Power is an amount, so its scale starts at nothing.
    if (/^[kM]?W$/.test(unit)) lo = Math.min(0, lo);
    const least = Math.max(Math.abs(hi) * 0.02, /^°/.test(unit) ? 1 : 0.01);
    if (hi - lo < least) { const mid = (hi + lo) / 2; lo = mid - least / 2; hi = mid + least / 2; }
    return { lo, hi };
  }, [mine, past, band, unit]);

  // Room above and under the line for its highest and lowest number.
  const y = useCallback((v: number) => FLOOR - 26 - ((v - scale.lo) / (scale.hi - scale.lo)) * (FLOOR - 52), [scale]);
  const count = range === 'day' ? Math.round((end - from) / step) : mine.length;
  const place = useCallback((w: number) => {
    const x = (i: number) => (Math.min(end - from, (i + 0.5) * step) / (end - from)) * w;
    return { x, near: (px: number) => Math.max(0, Math.min(count - 1, Math.floor(((px / Math.max(1, w)) * (end - from)) / step))) };
  }, [count, from, end, step]);
  const last = mine.reduce((n, s, i) => (s.v === null ? n : i), -1);

  const still = useCallback((w: number) => {
    const { x } = place(w);
    const lines = (list: { v: number | null }[]) => curve(list.map((s, i) => (s.v === null || i >= count ? null : [x(i), y(s.v)])));
    // The name of the grey line, above its right end: the only part today's line has not reached.
    const tail = past.slice(Math.floor(count * 0.76), count).flatMap((s) => (s.v === null ? [] : [y(s.v)]));
    const free = range === 'day' && before && tail.length > 0 && last < count * 0.72;
    const marks = timesAt(range, from, end, w);
    return (
      <>
        <line className="sg-grid" x1={0} x2={w} y1={FLOOR} y2={FLOOR} />
        {marks.map((m, i) => <text key={m.t} x={((m.t - from) / (end - from)) * w} y={HEIGHT - 4} textAnchor={range !== 'day' ? 'middle' : !i ? 'start' : i === marks.length - 1 ? 'end' : 'middle'}>{m.word}</text>)}
        {edges(band, x, y).map((d) => <path key={d} className="sg-band" d={d} />)}
        {lines(past).map((r) => <path key={r.from} className="sg-line is-past" d={r.d} />)}
        {lines(mine).map((r) => <path key={r.from} className="sg-line" d={r.d} />)}
        {free && <text x={w} y={Math.max(12, Math.min(...tail) - 9)} textAnchor="end">Yesterday</text>}
        {ends && reading(ends.high.v) !== reading(ends.low.v) && ([['High', ends.high, -11], ['Low', ends.low, 20]] as const).map(([name, p, dy]) => {
          const i = Math.min(mine.length - 1, Math.max(0, Math.floor((p.t - from) / step)));
          const v = range === 'month' ? p.v : mine[i]?.v;
          return v == null ? null : (
            <g key={name}>
              <circle className="sg-dot" cx={x(i)} cy={y(v)} r={3} />
              <text className="is-strong" x={Math.max(38, Math.min(w - 38, x(i)))} y={y(v) + dy} textAnchor="middle">{name} {withUnit(reading(p.v), unit)}</text>
            </g>
          );
        })}
      </>
    );
  }, [place, y, mine, past, band, count, last, range, before, from, end, step, ends, unit]);

  const moving = (w: number, at: number | null) => {
    const x = place(w).x;
    const v = at === null ? mine[last]?.v : mine[at]?.v;
    return (
      <>
        {at !== null && <line className="sg-rule" x1={x(at)} x2={x(at)} y1={4} y2={FLOOR} />}
        {at !== null && past[at]?.v != null && <circle className="sg-dot is-past" cx={x(at)} cy={y(past[at].v!)} r={4} />}
        {v != null && <circle className="sg-dot" cx={x(at ?? last)} cy={y(v)} r={5} />}
      </>
    );
  };
  const say = useCallback((i: number): Said | null => {
    const t = from + i * step;
    const lines = [
      ...(mine[i] ? [{ color: 'var(--text)', value: mine[i].v === null ? 'No report' : withUnit(reading(mine[i].v!), unit), name: { day: 'today', week: 'this week', month: 'on average' }[range] }] : []),
      ...(band[i] ? [{ value: `${reading(band[i].low.v)} to ${withUnit(reading(band[i].high.v), unit)}`, name: 'that day' }] : []),
      ...(past[i]?.v != null ? [{ color: 'var(--ghost)', value: withUnit(reading(past[i].v!), unit), name: range === 'day' ? 'yesterday' : `${range} before` }] : []),
    ];
    return { head: range === 'day' ? clock(t) : range === 'week' ? `${dayOf(t)}, ${clock(t)}` : dateOf(t), lines };
  }, [mine, past, band, from, step, range, unit]);

  // Today against the same moment yesterday; a week or a month against the average of the one before.
  const [a, b] = range === 'day' ? [Number.isFinite(live) ? live : null, past[mine.length - 1]?.v ?? null] : [mean(mine), mean(past)];
  const words = a === null || b === null || counts ? undefined : against(a - b, unit, range, Math.abs(b));
  return (
    <>
      <div className="sg-head"><p className="sg-sub">{words ?? ''}</p>{pick}</div>
      {some || before
        ? <Plot height={HEIGHT} label={`${range === 'day' ? 'Today' : `The last ${range}`}. ${words ?? ''}`} count={count} place={place} still={still} moving={moving} say={say} />
        : <Waiting ready={ready} height={HEIGHT} />}
    </>
  );
}

/** "0.7° warmer than this time yesterday" */
export function against(d: number, unit: string, range: Range, /** How big the reading is: a hundredth of it is no news. */ level = 0): string {
  const size = unit.startsWith('°') ? reading(Math.round(Math.abs(d) * 10) / 10) : reading(Math.abs(d));
  const than = range === 'day' ? 'this time yesterday' : BEFORE[range];
  if (Number(size.replace(/[^\d]/g, '')) === 0 || (!unit.startsWith('°') && Math.abs(d) < level / 100)) return range === 'day' ? 'The same as this time yesterday' : `On average the same as ${than}`;
  const word = unit.startsWith('°') ? (d > 0 ? 'warmer' : 'cooler') : d > 0 ? 'higher' : 'lower';
  return `${range === 'day' ? '' : 'On average '}${withUnit(size, unit)} ${word} than ${than}`;
}

/** The shape between the lowest and the highest of each day, broken where a day is missing. */
function edges(band: ReturnType<typeof extremes>[], x: (i: number) => number, y: (v: number) => number): string[] {
  const top = curve(band.map((b, i) => (b ? [x(i), y(b.high.v)] : null)));
  const low = curve(band.map((_, i) => { const j = band.length - 1 - i; const b = band[j]; return b ? [x(j), y(b.low.v)] : null; })).reverse();
  return top.map((t, i) => `${t.d}L${low[i].d.slice(1)}Z`);
}

/** The real highest and lowest, not those of an average. */
function extremes(all: Sample[], from: number, to: number) {
  let high: { t: number; v: number } | null = null, low: { t: number; v: number } | null = null;
  for (const [i, s] of all.entries()) {
    if (s.v === null || s.t >= to || (s.t < from && !(all[i + 1]?.t > from) && i < all.length - 1)) continue;
    const t = Math.max(from, s.t);
    const hi = s.t < from ? s.v : s.hi ?? s.v, lo = s.t < from ? s.v : s.lo ?? s.v;
    if (!high || hi > high.v) high = { t, v: hi };
    if (!low || lo < low.v) low = { t, v: lo };
  }
  return high && low ? { high, low } : null;
}

function timesAt(range: Range, from: number, end: number, w: number): { t: number; word: string }[] {
  if (range === 'day') return [0, 6, 12, 18, 24].map((h) => { const t = h === 24 ? end : new Date(from).setHours(h); return { t, word: hourOf(t) }; });
  const each = range === 'week' ? (w < 300 ? 2 : 1) : 7;
  const n = range === 'week' ? 7 : 30;
  // At noon of each day, where the day's own stretch is.
  return Array.from({ length: Math.ceil(n / each) }, (_, i) => midnight(end, i * each) + 12 * HOUR)
    .filter((t) => t > from + (end - from) * 0.04 && t < end - (end - from) * 0.04)
    .map((t) => ({ t, word: range === 'week' ? dayOf(t) : dateOf(t) }));
}
