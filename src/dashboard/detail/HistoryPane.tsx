import type { HassEntity } from '../../types';
import { isHot, isQuiet, reading, stateWords, withUnit } from './words';
import { usePast, type Past } from './past';

const HOURS = 24;

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * The last 24 hours. A number (the state, or one attribute) is a line; anything else is a
 * strip, filled while the device was on, open or home.
 */
export function HistoryPane({ e, attr, unit = '', title }: { e: HassEntity; attr?: string; unit?: string; title?: string }) {
  const past = usePast(e.entity_id, HOURS, attr);
  if (!past.length) return null;
  const end = Date.now();
  const start = Math.max(past[0].t, end - HOURS * 3_600_000);
  const numbers = past.filter((p): p is Past & { value: number } => p.value !== undefined);
  const line = attr ? numbers.length > 1 : false;
  if (attr && !line) return null;
  const values = numbers.map((p) => p.value);
  const said = line ? `Lowest ${withUnit(reading(Math.min(...values)), unit)}, highest ${withUnit(reading(Math.max(...values)), unit)}` : '';
  return (
    <section className="sd-part">
      <h3>{title ?? 'Last 24 hours'}</h3>
      {line ? <DayLine points={numbers} start={start} end={end} said={said} /> : <DayStrip e={e} past={past} start={start} end={end} />}
      <div className="sd-axis" aria-hidden><span>{clock(start)}</span><span>Now</span></div>
      {line && <p className="sd-sub">{said}</p>}
    </section>
  );
}

function DayStrip({ e, past, start, end }: { e: HassEntity; past: Past[]; start: number; end: number }) {
  const at = (t: number) => ((Math.max(t, start) - start) / Math.max(1, end - start)) * 100;
  const parts = past.map((p, i) => ({ state: p.state, from: at(p.t), to: at(past[i + 1]?.t ?? end), gone: p.state === 'unavailable' }));
  const times = past.filter((p, i) => !isQuiet(p.state) && (i === 0 || isQuiet(past[i - 1].state))).length;
  return (
    <div className="sd-strip" role="img" aria-label={`${stateWords(e)} now. Active ${times} ${times === 1 ? 'time' : 'times'} in the last 24 hours.`}>
      {parts.filter((p) => !isQuiet(p.state) || p.gone).map((p) => (
        <i key={p.from} className={p.gone ? 'is-gone' : isHot(e, p.state) ? 'is-hot' : ''} style={{ left: `${p.from}%`, width: `max(2px, ${p.to - p.from}%)` }} />
      ))}
    </div>
  );
}

function DayLine({ points, start, end, said }: { points: { t: number; value: number }[]; start: number; end: number; said: string }) {
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo || 1) * 0.1;
  const x = (t: number) => ((Math.max(t, start) - start) / Math.max(1, end - start)) * 300;
  const y = (v: number) => 60 - ((v - lo + pad) / (hi - lo + pad * 2)) * 60;
  // Steps, not slopes: the value stayed until the next report.
  const path = points.map((p, i) => (i ? `H${x(p.t).toFixed(1)}V${y(p.value).toFixed(1)}` : `M${x(p.t).toFixed(1)} ${y(p.value).toFixed(1)}`)).join('');
  return (
    <svg className="sd-day" viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label={said}><path d={`${path}H300`} /></svg>
  );
}
