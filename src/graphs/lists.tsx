// Graphs that are lists: rooms by how warm they are, doors by when they stood open, devices by
// what they used. Each one opens the device behind it.

import { useMemo, useState, type ReactNode } from 'react';
import { useAggregate } from '../hass/context';
import { warmthOf } from '../home/warmth';
import { clock, quarters } from './draw';
import { usePerKw } from './EnergyGraph';
import { howLong, laneOf, timesWord, type Lane } from './openings';
import { Waiting } from './Plot';
import { energyIn, kwh, stepsOf, totalOf, type Roles } from './power';
import { midnight, useChanges, useNow, useNumbers } from './record';
import type { Thing } from './things';

export type Open = (id: string) => void;

const FEW = 6;

function Row({ name, value, unit, hot, onOpen, label, children }: { name: string; value: string; unit?: string; hot?: boolean; onOpen: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" className={`sg-row${hot ? ' is-hot' : ''}`} onClick={onOpen} aria-label={label}>
      <span className="sg-name">{name}</span>
      {children}
      <b>{value}{unit && <small> {unit}</small>}</b>
    </button>
  );
}

/** The first few, and the rest when somebody asks. */
function useFew<T>(list: T[], few = FEW): [T[], ReactNode] {
  const [all, setAll] = useState(false);
  const left = list.length - few;
  if (left < 2) return [list, null];
  return [all ? list : list.slice(0, few), <button type="button" className="sh-quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${left} more`}</button>];
}

/** How warm each room has been today, on one scale, and is now. */
export function RoomRanges({ rooms, onOpen }: { rooms: Thing[]; onOpen: Open }) {
  const now = useNow();
  const from = midnight(now);
  const every = useMemo(() => rooms.flatMap((r) => r.ids), [rooms]);
  // One string for all rooms: it changes only when a room's number does.
  const live = useAggregate((s) => JSON.stringify(rooms.map((r) => warmthOf(r.ids, s))), every);
  const known = useMemo(() => (JSON.parse(live) as ({ id: string; v: number } | null)[])
    .flatMap((w, i) => (w ? [{ name: rooms[i].name, id: w.id, v: w.v }] : [])).sort((a, b) => b.v - a.v), [live, rooms]);
  const picked = known.map((r) => r.id).sort().join();
  const ids = useMemo(() => (picked ? picked.split(',') : []), [picked]);
  const { data } = useNumbers(ids, from, now, 'fine');
  const [shown, more] = useFew(known);
  const list = useMemo(() => known.map((r) => {
    let lo = r.v, hi = r.v;
    for (const p of data[r.id] ?? []) if (p.v !== null) { lo = Math.min(lo, p.lo ?? p.v); hi = Math.max(hi, p.hi ?? p.v); }
    return { ...r, lo, hi };
  }), [known, data]);
  if (!known.length) return <p className="sh-quiet">No room has said how warm it is.</p>;

  const [bottom, step] = scaleOf(Math.min(...list.map((r) => r.lo)), Math.max(...list.map((r) => r.hi)));
  const at = (v: number) => ((v - bottom) / (step * 2)) * 100;
  return (
    <>
      <p className="sg-say">{warmest(known)}</p>
      <div className="sg-rows">
        {shown.map((r) => {
          const { lo, hi } = list.find((x) => x.id === r.id)!;
          return (
            <Row key={r.id} name={r.name} value={`${Math.round(r.v)}°`} onOpen={() => onOpen(r.id)} label={`${r.name}, ${Math.round(r.v)}° now, between ${Math.round(lo)}° and ${Math.round(hi)}° today`}>
              <span className="sg-range" title={`Between ${lo.toFixed(1)}° and ${hi.toFixed(1)}° today`}>
                <i style={{ left: `${at(lo)}%`, width: `${at(hi) - at(lo)}%` }} /><u style={{ left: `${at(r.v)}%` }} />
              </span>
            </Row>
          );
        })}
      </div>
      <Axis words={[0, 1, 2].map((n) => `${bottom + step * n}°`)} />
      {more}
    </>
  );
}

/** Two round steps that hold every room. */
export function scaleOf(lo: number, hi: number): [bottom: number, step: number] {
  for (const step of [2, 4, 5, 10, 15, 20, 30]) {
    const round = Math.min(step, 5);
    const bottom = Math.floor(lo / round) * round;
    if (bottom + step * 2 >= hi) return [bottom, step];
  }
  return [Math.floor(lo / 50) * 50, 50];
}

/** The room furthest from the others is the one worth a sentence. */
export function warmest(rooms: { name: string; v: number }[]): string {
  const top = rooms[0], low = rooms[rooms.length - 1];
  const a = Math.round(low.v), b = Math.round(top.v);
  if (rooms.length === 1) return `${top.name} is ${b}°.`;
  if (b - a <= 1) return a === b ? `Every room is ${a}°.` : `Every room is ${a}° or ${b}°.`;
  const mid = rooms[Math.floor(rooms.length / 2)].v;
  return top.v - mid >= mid - low.v ? `${top.name} is the warmest, ${b}°.` : `${low.name} is the coolest, ${a}°.`;
}

const opens = (state: string) => ['on', 'open', 'opening', 'closing'].includes(state);
const DAY = 24 * 3_600_000;

/** When each door and window stood open in the last day. */
export function Openings({ doors, onOpen }: { doors: Thing[]; onOpen: Open }) {
  const now = useNow();
  const ids = useMemo(() => [...new Set(doors.flatMap((d) => d.ids))], [doors]);
  const live = useAggregate((s) => ids.map((id) => s[id]?.state ?? '').join('|'), ids);
  // The moment one of them moves, the graph runs up to that moment.
  const to = useMemo(() => Math.max(now, Date.now()), [now, live]);
  const from = to - DAY;
  const { data, ready } = useChanges(ids, from, to, live);
  const list = useMemo(() => {
    const state = new Map(ids.map((id, i) => [id, live.split('|')[i]]));
    return doors.map((d) => ({ ...d, open: d.ids.some((id) => opens(state.get(id) ?? '')), lane: laneOf(d.ids.map((id) => data[id] ?? []), from, to, opens) }));
  }, [doors, ids, live, data, from, to]);
  const used = list.filter((d) => d.lane.parts.length).sort((a, b) => Number(b.open) - Number(a.open) || b.lane.times - a.lane.times || b.lane.ms - a.lane.ms);
  const shut = list.filter((d) => !d.lane.parts.length && d.lane.known);
  const silent = list.filter((d) => !d.lane.parts.length && !d.lane.known);
  const [shown, more] = useFew(used);
  if (!ready) return <Waiting ready={false} height={160} />;
  if (silent.length === list.length) return <p className="sh-quiet">No history yet.</p>;
  return (
    <>
      <p className="sg-say">{openedMost(used, silent.length)}</p>
      {used.length > 0 && (
        <>
          <div className="sg-rows">
            {shown.map((d) => (
              <Row key={d.ids[0]} name={d.name} value={howLong(d.lane.ms)} onOpen={() => onOpen(d.ids[0])}
                label={`${d.name}, ${d.open ? 'open now, ' : ''}open for ${howLong(d.lane.ms)} in the last 24 hours`}>
                <Strip lane={d.lane} from={from} to={to} />
              </Row>
            ))}
          </div>
          <div className="sg-axis" aria-hidden>
            <span /><div className="is-placed">{quarters(from, to).map((q) => <span key={q.at} className={q.at > 0.6 ? 'is-late' : undefined} style={{ left: `${q.at * 100}%` }}>{q.word}</span>)}<span>Now</span></div><span />
          </div>
        </>
      )}
      {more}
      {used.length > 0 && shut.length > 0 && <p className="sh-quiet">{shut.length > 2 ? `${shut.length} others` : shut.map((d) => d.name).join(' and ')} stayed shut.</p>}
      {silent.length > 0 && <p className="sh-quiet">No full report from {silent.length > 2 ? `${silent.length} others` : silent.map((d) => d.name).join(' and ')}.</p>}
    </>
  );
}

function Strip({ lane, from, to }: { lane: Lane; from: number; to: number }) {
  return (
    <span className="sg-lane">
      {lane.parts.map((p) => (
        <i key={p.from} title={`Open from ${clock(p.from)} for ${howLong(p.to - p.from)}`} style={{ left: `${((p.from - from) / (to - from)) * 100}%`, width: `${((p.to - p.from) / (to - from)) * 100}%` }} />
      ))}
    </span>
  );
}

export function openedMost(used: { name: string; lane: Pick<Lane, 'times' | 'ms' | 'parts'> }[], silent: number): string {
  const most = used.reduce<(typeof used)[number] | null>((a, b) => (!a || b.lane.times > a.lane.times ? b : a), null);
  if (!most) return silent ? 'Nothing opened that we know of.' : 'Nothing opened.';
  if (!most.lane.times) return `${used[0].name} stood open all day.`;
  return `${most.name} opened ${timesWord(most.lane.times)}.`;
}

/** What used the most today, longest bar first. */
export function UsedMost({ devices, roles, onOpen }: { devices: Thing[]; /** The home's own meters, to say how big a share it was. */ roles?: Roles; onOpen: Open }) {
  const now = useNow();
  const from = midnight(now);
  const ids = useMemo(() => devices.map((d) => d.ids[0]), [devices]);
  const whole = useMemo(() => (roles ? [roles.solar, roles.load, roles.grid, roles.battery].filter((x): x is string => !!x) : []), [roles]);
  const all = useMemo(() => [...ids, ...whole], [ids, whole]);
  const per = usePerKw(all);
  const { data, ready } = useNumbers(ids, from, now, 'sums');
  const { data: home } = useNumbers(whole, from, now, 'fine');
  const list = useMemo(() => devices.map((d) => ({ ...d, kwh: energyIn(data[d.ids[0]], from, now, per(d.ids[0])) })).filter((d) => d.kwh >= 0.05).sort((a, b) => b.kwh - a.kwh), [devices, data, per, from, now]);
  const total = useMemo(() => (roles ? totalOf(stepsOf(home, roles, per, from, now, 5 * 60_000)) : null), [roles, home, per, from, now]);
  const [shown, more] = useFew(list, 5);
  if (!list.length) return <Waiting ready={ready} height={150}>Nothing has used much yet today.</Waiting>;
  return (
    <>
      <p className="sg-say">{shareWords(list[0].name, list[0].kwh, total && total.known > 0.9 ? total.used : 0)}</p>
      <div className="sg-rows is-used">
        {shown.map((d) => (
          <Row key={d.ids[0]} name={d.name} value={kwh(d.kwh)} unit="kWh" onOpen={() => onOpen(d.ids[0])} label={`${d.name}, ${kwh(d.kwh)} kilowatt hours today`}>
            <span className="sg-bar"><i style={{ width: `${(d.kwh / list[0].kwh) * 100}%` }} /></span>
          </Row>
        ))}
      </div>
      {more}
    </>
  );
}

/** "Hot Water used a third of today." A share only when the home's own meter agrees with it. */
export function shareWords(name: string, used: number, total: number): string {
  const p = total ? used / total : 0;
  if (!p || p > 1) return `${name} used the most.`;
  const near = ([[1 / 2, 'half'], [1 / 3, 'a third'], [1 / 4, 'a quarter']] as const).find(([s]) => Math.abs(p - s) <= 0.03);
  return p > 0.9 ? `${name} used nearly all of today’s power.` : `${name} used ${near ? near[1] : `${Math.round(p * 100)}%`} of today’s power.`;
}

const Axis = ({ words }: { words: string[] }) => <div className="sg-axis" aria-hidden><span /><div>{words.map((w) => <span key={w}>{w}</span>)}</div><span /></div>;
