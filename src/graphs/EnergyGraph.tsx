import { useCallback, useId, useMemo, useState } from 'react';
import { useAggregate } from '../hass/context';
import { kw } from '../components/chartData';
import { clock, curve, dayOf, hourOf, longDayOf, ticks } from './draw';
import { Plot, Ranges, Waiting, type Said } from './Plot';
import { kwh, ownShare, stepsOf, totalOf, type Roles, type Step, type Total } from './power';
import { midnight, useNow, useNumbers } from './record';

const MIN = 60_000;
const HEIGHT = 224;
/** Room at the right for the scale, and at the bottom for the time. */
const RIGHT = 48;
const FLOOR = HEIGHT - 24;

const idsOf = (r: Roles) => [r.solar, r.load, r.grid, r.battery].filter((id): id is string => !!id);

/** Kilowatts from whatever each meter counts in. */
export function usePerKw(ids: string[]): (id: string) => number {
  const units = useAggregate((s) => ids.map((id) => s[id]?.attributes.unit_of_measurement ?? '').join('|'), ids);
  return useMemo(() => {
    const at = new Map(ids.map((id, i) => [id, { kW: 1, MW: 1000 }[units.split('|')[i]] ?? 0.001]));
    return (id: string) => at.get(id) ?? 0.001;
  }, [ids, units]);
}

/** Today so far, as five-minute steps. Shared by the cards that add it up. */
export function useToday(roles: Roles) {
  const now = useNow();
  const ids = useMemo(() => idsOf(roles), [roles]);
  const per = usePerKw(ids);
  const from = midnight(now);
  const { data, ready } = useNumbers(ids, from, now, 'fine');
  const steps = useMemo(() => stepsOf(data, roles, per, from, now, 5 * MIN), [data, roles, per, from, now]);
  return { steps, total: useMemo(() => totalOf(steps), [steps]), ready, now, from };
}

/** How the home made and used power, today or day by day. */
export function EnergyGraph({ roles }: { roles: Roles }) {
  const [range, setRange] = useState<'day' | 'week'>('day');
  const pick = <Ranges value={range} options={[['day', 'Today'], ['week', 'Week']]} onPick={setRange} />;
  return range === 'day' ? <Today roles={roles} pick={pick} /> : <Week roles={roles} pick={pick} />;
}

function Head({ say, sub, pick }: { say: string; sub?: string; pick?: React.ReactNode }) {
  return (
    <div className="sg-head">
      <div><p className="sg-say">{say}</p>{sub && <p className="sg-sub">{sub}</p>}</div>
      {pick}
    </div>
  );
}

const NB = '\u00a0';

function Today({ roles, pick }: { roles: Roles; pick: React.ReactNode }) {
  const { steps, total, ready, now, from } = useToday(roles);
  const line = useMemo(() => pairs(steps), [steps]);
  const some = steps.some((s) => s.home !== null || s.solar !== null);
  const sun = !!roles.solar;
  const end = midnight(now, -1);
  const fade = useId();
  const max = line.reduce((n, s) => Math.max(n, s.solar ?? 0, s.home ?? 0), 0.2);

  const place = useCallback((w: number) => {
    const across = Math.max(1, w - RIGHT);
    const x = (i: number) => ((line[i].t + line[i].ms / 2 - from) / (end - from)) * across;
    return { x, near: (px: number) => Math.max(0, Math.min(line.length - 1, Math.floor(((px / across) * (end - from)) / (10 * MIN)))) };
  }, [line, from, end]);
  const y = useCallback((v: number) => FLOOR - (v / (max * 1.12)) * (FLOOR - 6), [max]);

  const still = useCallback((w: number) => {
    const { x } = place(w);
    const across = w - RIGHT;
    const at = (key: 'solar' | 'home') => curve(line.map((s, i) => (s[key] === null ? null : [x(i), y(s[key])])));
    const made = sun ? at('solar') : [];
    const main = sun ? 'solar' : 'home';
    const top = line.reduce((best, s, i) => ((s[main] ?? 0) > (line[best]?.[main] ?? 0) ? i : best), 0);
    const high = line[top]?.[main] ?? 0;
    // A number on the peak, if the other line leaves it room.
    const clear = high > max * 0.25 && (!sun || line.every((s, i) => Math.abs(x(i) - x(top)) > 34 || (s.home ?? 0) < high));
    return (
      <>
        <defs><linearGradient id={fade} className="sg-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" /><stop offset="1" /></linearGradient></defs>
        <Scale max={max} y={y} w={w} unit="kW" />
        {(w < 460 ? [0, 6, 12, 18] : [0, 3, 6, 9, 12, 15, 18, 21]).map((h) => {
          const t = new Date(from).setHours(h);
          return <text key={h} x={((t - from) / (end - from)) * across} y={HEIGHT - 4} textAnchor={h ? 'middle' : 'start'}>{hourOf(t)}</text>;
        })}
        {made.map((r) => (
          <g key={r.from}>
            <path d={`${r.d}L${r.to.toFixed(1)},${FLOOR}L${r.from.toFixed(1)},${FLOOR}Z`} fill={`url(#${fade})`} />
            <path d={r.d} className="sg-line is-sun" />
          </g>
        ))}
        {at('home').map((r) => <path key={r.from} d={r.d} className="sg-line" />)}
        {clear && <text className="is-strong" x={Math.max(22, Math.min(across - 22, x(top)))} y={y(high) - 9} textAnchor="middle">{kw(high)} kW</text>}
      </>
    );
  }, [place, line, y, sun, max, from, end, fade]);

  const moving = (w: number, at: number | null) => {
    const last = line.length - 1;
    const s = line[at ?? last];
    if (!s) return null;
    const px = place(w).x(at ?? last);
    return (
      <>
        {at !== null && <line className="sg-rule" x1={px} x2={px} y1={4} y2={FLOOR} />}
        {sun && s.solar !== null && <circle className="sg-dot is-sun" cx={px} cy={y(s.solar)} r={5} />}
        {s.home !== null && <circle className="sg-dot" cx={px} cy={y(s.home)} r={5} />}
      </>
    );
  };
  const say = useCallback((i: number): Said | null => {
    const s = line[i];
    if (!s) return null;
    const lines = [
      ...(sun ? [{ color: 'var(--sun)', value: s.solar === null ? 'No report' : `${kw(s.solar)} kW`, name: 'solar' }] : []),
      { color: 'var(--text)', value: s.home === null ? 'No report' : `${kw(s.home)} kW`, name: 'home' },
    ];
    return { head: clock(s.t), lines };
  }, [line, sun]);

  const made = total.made >= 0.05;
  const words = !some ? (ready ? 'Nothing recorded yet today.' : 'Today')
    : !total.known ? `Made ${kwh(total.made)}${NB}kWh today.`
      : made ? `Made ${kwh(total.made)}${NB}kWh, used${NB}${kwh(total.used)}.` : `Used ${kwh(total.used)}${NB}kWh so far today.`;
  const spare = total.known > 0 && total.made > total.used;
  const sub = !some ? undefined
    : total.known && total.known < 0.9 ? 'Your home’s meter was silent for part of the day.'
      : spare ? (roles.battery ? 'The rest charged the battery or went to the grid.' : 'The rest went to the grid.') : undefined;
  return (
    <>
      <Head say={words} sub={sub} pick={pick} />
      {sun && some && <p className="sg-key"><Now id={roles.solar!} color="var(--sun)" name="Solar" /><Now id={roles.load} color="var(--text)" name="Home" /></p>}
      {some ? <Plot height={HEIGHT} label={`Power today. ${words}`} count={line.length} place={place} still={still} moving={moving} say={say} /> : <Waiting ready={ready} height={HEIGHT}>No history yet.</Waiting>}
    </>
  );
}

/** Ten minutes at a time: a kettle still shows, and a phone can draw it. */
function pairs(steps: Step[]): Step[] {
  const out: Step[] = [];
  const mean = (a: number | null, b: number | null | undefined) => (a === null ? b ?? null : b == null ? a : (a + b) / 2);
  for (let i = 0; i < steps.length; i += 2) {
    const a = steps[i], b = steps[i + 1];
    out.push(b ? { ...a, ms: a.ms + b.ms, solar: mean(a.solar, b.solar), home: mean(a.home, b.home) } : a);
  }
  return out;
}

/** A line's name, and what it reads right now. */
function Now({ id, color, name }: { id?: string; color: string; name: string }) {
  const live = useAggregate((s) => {
    const e = id ? s[id] : undefined;
    const n = e && e.state.trim() !== '' ? Number(e.state) : NaN;
    if (!Number.isFinite(n)) return '';
    return `${kw(Math.max(0, n) * ({ kW: 1, MW: 1000 }[String(e!.attributes.unit_of_measurement)] ?? 0.001))} kW`;
  }, [id]);
  return <span><i style={{ background: color }} />{name}{live && <b>{live}</b>}</span>;
}

function Scale({ max, y, w, unit }: { max: number; y: (v: number) => number; w: number; unit: string }) {
  const at = ticks(max);
  return at.map((v, i) => (
    <g key={v}>
      <line className="sg-grid" x1={0} x2={w - RIGHT} y1={y(v)} y2={y(v)} />
      <text x={w} y={y(v) + 4} textAnchor="end">{v}{i === at.length - 1 && v ? ` ${unit}` : ''}</text>
    </g>
  ));
}

const DAYS = 7;
const SOURCES = [['sun', 'Sun', 'var(--sun)'], ['battery', 'Battery', 'var(--store)'], ['grid', 'Grid', 'var(--mains)']] as const;
interface Day { t: number; total: Total; today: boolean }

function Week({ roles, pick }: { roles: Roles; pick: React.ReactNode }) {
  const now = useNow(30);
  const ids = useMemo(() => idsOf(roles), [roles]);
  const per = usePerKw(ids);
  const from = midnight(now, DAYS - 1);
  const { data, ready } = useNumbers(ids, from, now, 'fine');
  const list = useMemo<Day[]>(() => Array.from({ length: DAYS }, (_, i) => {
    const t = midnight(now, DAYS - 1 - i);
    const end = Math.min(now, midnight(now, DAYS - 2 - i));
    return { t, today: i === DAYS - 1, total: totalOf(stepsOf(data, roles, per, t, end, 5 * MIN)) };
  }), [data, roles, per, now]);
  const parts = SOURCES.filter(([k]) => (k === 'grid' ? true : k === 'sun' ? roles.solar : roles.battery));
  const max = Math.max(0.5, ...list.map((d) => d.total.used));
  // A usual day: whole days that were recorded nearly from end to end.
  const whole = list.filter((d) => !d.today && d.total.known > 0.9);
  const usual = whole.length > 1 ? whole.reduce((n, d) => n + d.total.used, 0) / whole.length : 0;
  const some = list.some((d) => d.total.known > 0);

  const place = useCallback((w: number) => {
    const slot = Math.max(1, (w - RIGHT) / DAYS);
    return { x: (i: number) => slot * (i + 0.5) + Math.min(12, slot / 4), near: (px: number) => Math.max(0, Math.min(DAYS - 1, Math.floor(px / slot))) };
  }, []);
  const y = (v: number) => FLOOR - (v / (max * 1.08)) * (FLOOR - 6);
  const moving = (w: number, at: number | null) => {
    const slot = (w - RIGHT) / DAYS;
    const bar = Math.min(24, slot * 0.5);
    return (
      <>
        <Scale max={max} y={y} w={w} unit="kWh" />
        {list.map((d, i) => {
          const x = slot * i + (slot - bar) / 2;
          const seen = parts.filter(([k]) => d.total[k] > max * 0.004);
          let sum = 0;
          return (
            <g key={d.t} opacity={at === null || at === i ? 1 : 0.35}>
              {seen.map(([k, , color], j) => {
                const low = y(sum) - (j ? 1 : 0);
                sum += d.total[k];
                const top = Math.min(low - 1, y(sum) + (j < seen.length - 1 ? 1 : 0));
                const r = j === seen.length - 1 ? Math.min(4, low - top) : 0;
                return <path key={k} fill={color} d={`M${x},${low}V${top + r}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}V${low}Z`} />;
              })}
              <text className={d.today ? 'is-strong' : undefined} x={x + bar / 2} y={HEIGHT - 4} textAnchor="middle">{d.today && w >= 300 ? 'Today' : dayOf(d.t)}</text>
            </g>
          );
        })}
        {usual > 0 && <line className="sg-usual" x1={0} x2={w - RIGHT} y1={y(usual)} y2={y(usual)} />}
      </>
    );
  };
  const say = (i: number): Said | null => {
    const { total, today, t } = list[i];
    const name = today ? 'Today' : longDayOf(t);
    if (!total.known) return { head: `${name}, nothing recorded`, lines: [] };
    return {
      head: `${name}, ${kwh(total.used)} kWh${total.known < 0.9 && !today ? ', part of the day' : ''}`,
      lines: parts.length > 1 ? parts.map(([k, n, color]) => ({ color, value: kwh(total[k]), name: n.toLowerCase() })) : [],
    };
  };

  const all = list.reduce((n, d) => ({ ...n, used: n.used + d.total.used, sun: n.sun + d.total.sun, battery: n.battery + d.total.battery, grid: n.grid + d.total.grid }), { made: 0, used: 0, sun: 0, battery: 0, grid: 0, known: 1 });
  const share = ownShare(all);
  const most = (k: 'grid' | 'used') => list.reduce((a, b) => (b.total[k] > a.total[k] ? b : a));
  const heavy = most(share ? 'grid' : 'used');
  const day = heavy.today ? 'Today' : longDayOf(heavy.t);
  const words = !some ? (ready ? 'Nothing recorded this week.' : 'This week') : share ? `${share}% was your own this${NB}week.` : `Used ${kwh(all.used)}${NB}kWh this${NB}week.`;
  const sub = !some || whole.length < 2 ? undefined : !share ? `${day} used the most.` : heavy.total.grid >= 0.05 ? `${day} took the most from the grid.` : undefined;
  return (
    <>
      <Head say={words} sub={sub} pick={pick} />
      {some && (parts.length > 1 || usual > 0) && (
        <p className="sg-key">
          {parts.length > 1 && parts.map(([k, name, color]) => <span key={k}><i className="is-block" style={{ background: color }} />{name}</span>)}
          {usual > 0 && <span><i className="is-usual" />Usual day<b>{kwh(usual)} kWh</b></span>}
        </p>
      )}
      {some ? <Plot height={HEIGHT} label={`Energy this week. ${words}`} count={DAYS} place={place} moving={moving} say={say} /> : <Waiting ready={ready} height={HEIGHT} />}
    </>
  );
}

/** Where today's power came from, in one bar and three lines. */
export function SourceSplit({ roles }: { roles: Roles }) {
  const { total, ready } = useToday(roles);
  const parts = SOURCES.filter(([k]) => (k === 'grid' ? true : k === 'sun' ? roles.solar : roles.battery));
  if (!total.known) return <Waiting ready={ready} height={150}>Nothing recorded yet today.</Waiting>;
  const share = ownShare(total);
  return (
    <>
      <p className="sg-say">{total.used < 0.05 ? 'Next to nothing used yet.' : share === 100 ? 'All of it was your own.' : share ? `${share}% was your own.` : 'All of it came from the grid.'}</p>
      <div className="sg-split" aria-hidden>{parts.filter(([k]) => total[k] >= 0.05).map(([k, , color]) => <i key={k} style={{ flexGrow: total[k], background: color }} />)}</div>
      <dl className="sg-sources">
        {parts.map(([k, name, color]) => <div key={k}><dt><i style={{ background: color }} />{k === 'sun' ? 'Straight from the sun' : name}</dt><dd>{kwh(total[k])}<small> kWh</small></dd></div>)}
      </dl>
    </>
  );
}
