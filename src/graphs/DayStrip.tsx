import { useCallback, useMemo } from 'react';
import { isHot, isQuiet, stateWords } from '../dashboard/detail/words';
import type { HassEntity } from '../types';
import { domainOf } from '../util';
import { clock, quarters } from './draw';
import { howLong, laneOf, timesWord, type Lane } from './openings';
import { Plot, type Said } from './Plot';
import { useChanges, useNow, type Change } from './record';

const DAY = 24 * 3_600_000, STEP = 5 * 60_000;
const BAR = 20, HEIGHT = 44;

interface Run { state: string; from: number; to: number }

/** The last 24 hours of something that is on or off: a sentence, and a strip filled while it was on. */
export function DayStrip({ e }: { e: HassEntity }) {
  const now = useNow();
  const ids = useMemo(() => [e.entity_id], [e.entity_id]);
  const to = useMemo(() => Math.max(now, Date.now()), [now, e.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = to - DAY;
  const { data } = useChanges(ids, from, to, e.state);
  const past = data[e.entity_id];
  const runs = useMemo(() => runsOf(past ?? [], from, to), [past, from, to]);
  const words = useMemo(() => dayWords(e, laneOf([past ?? []], from, to, (s) => !isQuiet(s)), runs.length === 1), [e, past, from, to, runs]);

  const count = DAY / STEP;
  const place = useCallback((w: number) => ({
    x: (i: number) => ((i + 0.5) / count) * w,
    near: (px: number) => Math.max(0, Math.min(count - 1, Math.floor((px / Math.max(1, w)) * count))),
  }), [count]);
  const still = useCallback((w: number) => {
    const x = (t: number) => ((t - from) / DAY) * w;
    return (
      <>
        <rect className="sg-day" width={w} height={BAR} rx={6} />
        {runs.filter((r) => !isQuiet(r.state) || r.state === 'unavailable').map((r) => (
          <rect key={r.from} className={`sg-run${r.state === 'unavailable' ? ' is-gone' : isHot(e, r.state) ? ' is-hot' : ''}`} x={Math.min(w - 3, x(r.from))} width={Math.max(3, x(r.to) - x(r.from))} height={BAR} rx={2} />
        ))}
        {quarters(from, to).map((q) => <text key={q.at} x={q.at * w} y={HEIGHT - 6} textAnchor="middle">{q.word}</text>)}
        <text x={w} y={HEIGHT - 6} textAnchor="end">Now</text>
      </>
    );
  }, [runs, e, from, to]);
  const moving = (w: number, at: number | null) => at !== null && <line className="sg-rule is-strong" x1={place(w).x(at)} x2={place(w).x(at)} y1={-3} y2={BAR + 3} />;
  const say = useCallback((i: number): Said | null => {
    // Two minutes of light are drawn wider than they were, so what is close counts too.
    const a = from + i * STEP, b = a + STEP;
    const within = (more: number) => runs.filter((r) => r.from < b + more && r.to > a - more);
    const on = (list: Run[]) => list.find((r) => !isQuiet(r.state));
    const run = on(within(0)) ?? on(within(STEP)) ?? within(0).pop();
    if (!run) return { head: clock(a), lines: [{ value: 'No report', name: '' }] };
    const when = run.to >= to ? (run.from <= from ? 'all day' : `since ${clock(run.from)}`) : run.from <= from ? `until ${clock(run.to)}` : `for ${howLong(run.to - run.from)}`;
    return { head: clock(Math.max(a, Math.min(b, run.from), Math.min(a, run.to))), lines: [{ value: stateWords(e, run.state), name: when }] };
  }, [runs, e, from, to]);

  if (!runs.length) return null;
  return (
    <section className="sd-part sg-strip">
      <h3>Last 24 hours</h3>
      {words && <p className="sg-sub">{words}</p>}
      <Plot height={HEIGHT} label={`The last 24 hours. ${words}`} count={count} place={place} still={still} moving={moving} say={say} />
    </section>
  );
}

/** One stretch for each state, without the reports that changed nothing. */
function runsOf(past: Change[], from: number, to: number): Run[] {
  const out: Run[] = [];
  for (const c of past) {
    const t = Math.min(to, Math.max(from, c.t));
    const last = out[out.length - 1];
    if (last) last.to = t;
    if (last?.state !== c.state) out.push({ state: c.state, from: t, to: t });
  }
  if (out.length) out[out.length - 1].to = to;
  return out.filter((r) => r.to > r.from);
}

const DID: Record<string, string> = {
  light: 'Turned on', switch: 'Turned on', fan: 'Turned on', input_boolean: 'Turned on', climate: 'Turned on', humidifier: 'Turned on', alarm_control_panel: 'Turned on',
  cover: 'Opened', valve: 'Opened', lock: 'Unlocked', media_player: 'Played', vacuum: 'Went out', lawn_mower: 'Went out',
};

/** "Opened six times, 14 min in all." Says less when less is known. */
export function dayWords(e: HassEntity, lane: Lane, /** It said the same thing the whole time. */ same = true): string {
  const { times, ms, parts, known } = lane;
  const kind = domainOf(e.entity_id);
  if (!parts.length) {
    if (!known || !isQuiet(e.state) || e.state === 'unavailable' || e.state === 'unknown') return '';
    return kind === 'media_player' ? 'Nothing played.' : same ? `${stateWords(e)} all day.` : '';
  }
  const senses = kind === 'binary_sensor';
  const on = senses ? stateWords(e, 'on') : '';
  if (!times) return ms >= DAY - STEP && !isQuiet(e.state) ? `${stateWords(e)} all day.` : `${senses ? on : DID[kind] === 'Opened' ? 'Open' : DID[kind] === 'Unlocked' ? 'Unlocked' : 'On'} for ${howLong(ms)}.`;
  const did = senses ? (on === 'Open' ? 'Opened' : on) : DID[kind] ?? 'Active';
  return `${did} ${timesWord(times)}, ${howLong(ms)}${times > 1 ? ' in all' : ''}.`;
}
