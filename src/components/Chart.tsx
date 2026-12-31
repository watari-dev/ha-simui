import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries, ColorType, CrosshairMode, LineSeries, LineStyle, createChart,
  type AutoscaleInfo, type IChartApi, type ISeriesApi, type LineData, type SeriesType, type Time, type UTCTimestamp, type WhitespaceData,
} from 'lightweight-charts';
import type { ChartSeries, ChartSpec } from '../dashboard/types';
import { useAggregate } from '../hass/context';
import { useEvery, useHistoryFeed, type HistoryWindow } from '../hass/history';
import { useTheme } from '../home/theme';
import { formatNumber } from '../util';
import { energyOf, evenly, kw, onScale } from './chartData';

const HOUR = 3_600_000;
type RangeId = 'today' | 'own' | '24h' | '7d' | '30d';
const DAYS: [RangeId, string, HistoryWindow][] = [['7d', '7 days', { value: 7, unit: 'd' }], ['30d', '30 days', { value: 30, unit: 'd' }]];
const DAY: [RangeId, string, HistoryWindow] = ['24h', '24 hours', { value: 24, unit: 'h' }];
/** Since midnight. Just after it, the last hour, so there is something to see. */
const today = (): HistoryWindow => ({ value: Math.max(1, (Date.now() - new Date().setHours(0, 0, 0, 0)) / HOUR), unit: 'h' });

const spanWords = ({ value, unit }: HistoryWindow) => (unit === 'd' || value % 24 === 0 ? `${unit === 'd' ? value : value / 24} days` : `${value} hours`);

/** Same order everywhere: cool, lamp, good, then the rest. No red: that means trouble. */
const PALETTE = ['--cool', '--warm', '--up', '--violet', '--pink', '--teal'];
const colorOf = (s: ChartSeries, i: number) => s.color ?? `var(${PALETTE[i % PALETTE.length]})`;
const nameOf = (s: ChartSeries) => s.name ?? (s.entity.split('.')[1] ?? s.entity).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

interface Drawn { points: { t: number; v: number | null }[]; unit: string }

/** Watts and kilowatts on one scale, in the unit that reads best. */
function useDrawn(spec: ChartSpec, win: HistoryWindow, again: number) {
  const entities = useMemo(() => spec.series.map((s) => s.entity), [spec.series]);
  const units = useAggregate((s) => entities.map((id) => s[id]?.attributes.unit_of_measurement ?? '').join('|'), entities);
  const { data, ready } = useHistoryFeed(entities, win, again);
  return useMemo(() => {
    const span = win.value * (win.unit === 'd' ? 24 : 1) * HOUR;
    const step = Math.max(5, Math.round(span / 288 / 60_000)) * 60_000;
    const to = Date.now();
    const unit = units.split('|');
    const power = unit.every((u) => u === 'W' || u === 'kW');
    const big = power && (unit.includes('kW') || entities.some((id) => data[id]?.some((p) => Math.abs(p.v) >= 1000)));
    const lines: Drawn[] = entities.map((id, i) => {
      const scale = big && unit[i] === 'W' ? 0.001 : 1;
      const points = data[id]?.length ? evenly(data[id], to - span, to, step) : [];
      return { points: scale === 1 ? points : points.map((p) => ({ t: p.t, v: p.v === null ? null : p.v * scale })), unit: big ? 'kW' : unit[i] };
    });
    return { lines, step, ready, power, some: lines.some((l) => l.points.length) };
  }, [data, units, ready, win.value, win.unit]); // eslint-disable-line react-hooks/exhaustive-deps
}

const say = (n: number, unit: string) => `${unit === 'kW' ? kw(n) : formatNumber(n)}${unit === '%' || unit.startsWith('°') || !unit ? unit : ` ${unit}`}`;

/**
 * History as lines on one scale, on the right. Above it, what each line is now; pointing at the
 * chart shows that moment instead. `totals` adds up power as kWh, for "today so far".
 */
export function Chart({ spec, rangeToggle = false, totals = false }: { spec: ChartSpec; rangeToggle?: boolean; totals?: boolean }) {
  const own = `${spec.window.value}${spec.window.unit}`;
  const known = own === '7d' || own === '30d' || own === '24h';
  const [range, setRange] = useState<RangeId>(totals ? 'today' : known ? own : 'own');
  // A chart left open on a wall keeps up, but only while somebody can see it.
  const again = useEvery(5);
  const ranges: typeof DAYS = totals ? [['today', 'Today', spec.window], ...DAYS] : known ? [DAY, ...DAYS] : [DAY, ['own', spanWords(spec.window), spec.window], ...DAYS];
  const win = useMemo(
    () => (!rangeToggle ? spec.window : range === 'today' ? today() : range === 'own' ? spec.window : [DAY, ...DAYS].find((r) => r[0] === range)![2]),
    [rangeToggle, range, own, again], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const drawn = useDrawn(spec, win, again);
  const [at, setAt] = useState<number | null>(null);

  return (
    <div className="simui-chart" role="group" aria-label={spec.title ?? `History of ${spec.series.map(nameOf).join(', ')}`}>
      {(spec.title || spec.header.showCurrent || rangeToggle) && (
        <div className="simui-chart-head">
          {spec.title && <span className="simui-chart-title">{spec.title}</span>}
          {spec.header.showCurrent && (
            <div className="simui-chart-readout">
              {spec.series.map((s, i) => <Readout key={`${s.entity}-${i}`} series={s} color={colorOf(s, i)} line={drawn.lines[i]} at={at} step={drawn.step} totals={totals && drawn.power} />)}
            </div>
          )}
          {rangeToggle && (
            <div className="simui-range-toggle" role="group" aria-label="Time shown">
              {ranges.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={range === id} className={`simui-range-btn${range === id ? ' active' : ''}`} onClick={() => setRange(id)}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="simui-chart-box">
        <Canvas spec={spec} lines={drawn.lines} step={drawn.step} byDay={win.unit === 'd'} onAt={setAt} />
        {!drawn.some && <p className="simui-chart-msg">{drawn.ready ? 'No history yet.' : 'Loading history…'}</p>}
      </div>
    </div>
  );
}

/** One line's name, and its value: at the pointer, added up, or now. */
function Readout({ series, color, line, at, step, totals }: {
  series: ChartSeries; color: string; line: Drawn; at: number | null; step: number; totals: boolean;
}) {
  const live = useAggregate((s) => s[series.entity]?.state ?? '', [series.entity]);
  const sum = useMemo(() => (totals ? energyOf(line.points, step, line.unit === 'kW' ? 1 : 1000) : 0), [totals, line, step]);
  const unit = useAggregate((s) => String(s[series.entity]?.attributes.unit_of_measurement ?? ''), [series.entity]);
  const now = Number(live) * (unit === 'W' && line.unit === 'kW' ? 0.001 : 1);
  const past = at === null ? undefined : line.points[at]?.v;
  const text = at !== null ? (past == null ? '–' : say(past, line.unit))
    : totals ? (line.points.length ? `${kw(sum)} kWh` : '–')
      : live === 'unknown' ? 'No report yet' : live === 'unavailable' || live === '' ? 'Offline' : Number.isFinite(now) ? say(now, line.unit) : live;
  return (
    <span className="simui-chart-cur">
      <i className="simui-chart-dot" style={{ background: color }} />
      <span className="simui-chart-cur-name">{nameOf(series)}</span>
      <b className="simui-chart-cur-val">{text}</b>
    </span>
  );
}

/** The chart library, made once and fed when the lines change. */
function Canvas({ spec, lines, step, byDay, onAt }: { spec: ChartSpec; lines: Drawn[]; step: number; byDay: boolean; onAt: (i: number | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<SeriesType>[]>([]);
  const reach = useRef({ size: 0, unit: '' });
  const { dark } = useTheme(); // the canvas cannot read CSS colours by itself
  const shape = JSON.stringify([spec.series, spec.axes, spec.thresholds, byDay, dark]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const css = getComputedStyle(el);
    const real = (c: string) => {
      const name = c.trim().match(/^(?:var\(\s*)?(--[\w-]+)/)?.[1];
      return name ? css.getPropertyValue(name).trim() || c : c;
    };
    const quiet = { borderVisible: false, textColor: real('--muted') };
    const c = createChart(el, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: real('--muted'), fontFamily: css.fontFamily, fontSize: 12, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: real('--hairline') } },
      rightPriceScale: { ...quiet, visible: true, scaleMargins: { top: 0.08, bottom: 0.04 } },
      leftPriceScale: { visible: false },
      timeScale: { borderVisible: false, timeVisible: !byDay, secondsVisible: false, fixLeftEdge: true, fixRightEdge: true,
        // Midnight is a time here, not the number of the day.
        ...(!byDay && { tickMarkFormatter: (t: Time) => new Date(Number(t) * 1000).toISOString().slice(11, 16) }) },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: real('--muted'), width: 1, style: LineStyle.Dotted, labelBackgroundColor: real('--surface-2') },
        horzLine: { visible: false, labelVisible: false },
      },
      handleScale: false,
      handleScroll: false,
    });
    chart.current = c;
    // One scale is drawn. A line that saved its own second scale keeps it, unlabelled.
    const main = spec.series[0]?.axisId ?? spec.axes[0]?.id;
    series.current = spec.series.map((s, i) => {
      const axis = spec.axes.find((a) => a.id === (s.axisId ?? spec.axes[0]?.id));
      const color = real(colorOf(s, i));
      const width = Math.max(1, Math.min(4, Math.round(s.strokeWidth ?? 2))) as 1 | 2 | 3 | 4;
      const shared = {
        priceScaleId: !axis || axis.id === main ? 'right' : `own-${axis.id}`,
        lineWidth: width,
        priceLineVisible: false,
        lastValueVisible: spec.series.length === 1,
        crosshairMarkerRadius: 4,
        priceFormat: {
          type: 'custom' as const,
          minMove: 0.01,
          formatter: (v: number) => {
            const { size, unit } = reach.current;
            return `${onScale(v, size)}${unit === '%' || unit.startsWith('°') || !unit ? unit : ` ${unit}`}`;
          },
        },
        autoscaleInfoProvider: (fit: () => AutoscaleInfo | null): AutoscaleInfo | null => {
          if (axis?.min != null && axis.max != null) return { priceRange: { minValue: axis.min, maxValue: axis.max } };
          const got = fit();
          // Power is an amount, so its scale starts at nothing. A temperature only has highs and lows.
          if (!got?.priceRange || !/^k?W$/.test(reach.current.unit)) return got;
          return { ...got, priceRange: { ...got.priceRange, minValue: Math.min(0, got.priceRange.minValue) } };
        },
      };
      return s.fill === 'area'
        ? c.addSeries(AreaSeries, { ...shared, lineColor: color, topColor: fade(color, s.opacity ?? 0.18), bottomColor: fade(color, 0.02) })
        : c.addSeries(LineSeries, { ...shared, color });
    });
    for (const t of spec.thresholds ?? []) {
      series.current[0]?.createPriceLine({ price: t.value, color: real(t.color), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
    }
    c.subscribeCrosshairMove((p) => onAt(p.point && p.logical != null ? Math.round(p.logical) : null));
    const ro = new ResizeObserver(([e]) => { if (chart.current === c) { c.resize(e.contentRect.width, e.contentRect.height); c.timeScale().fitContent(); } });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.current = null;
      series.current = [];
      c.remove();
    };
  }, [shape]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    // The labels belong to the first line's scale.
    const scaleOf = (i: number) => spec.series[i]?.axisId ?? spec.axes[0]?.id;
    const on = lines.filter((_, i) => scaleOf(i) === scaleOf(0));
    let lo = Infinity, hi = -Infinity;
    for (const l of on) for (const p of l.points) if (p.v !== null) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
    reach.current = { size: hi > lo ? hi - lo : Math.abs(hi), unit: on.every((l) => l.unit === on[0].unit) ? on[0]?.unit ?? '' : '' };
    // The library writes times as UTC; shifted, they read as the clock on the wall.
    const shift = new Date().getTimezoneOffset() * 60;
    lines.forEach((l, i) => {
      const data: (LineData<Time> | WhitespaceData<Time>)[] = l.points.map((p) => {
        const time = (Math.floor(p.t / 1000) - shift) as UTCTimestamp;
        return p.v === null ? { time } : { time, value: p.v };
      });
      (series.current[i] as ISeriesApi<'Line'> | undefined)?.setData(data);
    });
    c.timeScale().fitContent();
  }, [lines, step, shape]);

  // The numbers above say the same in words a screen reader can read.
  return <div className="simui-chart-canvas" ref={host} aria-hidden="true" />;
}

function fade(color: string, alpha: number): string {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (!hex) return color;
  const six = hex.length === 3 ? [...hex].map((x) => x + x).join('') : hex;
  return `rgba(${[0, 2, 4].map((i) => parseInt(six.slice(i, i + 2), 16)).join(', ')}, ${alpha})`;
}
