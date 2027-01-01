import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import type { HassEntity } from '../../types';
import { useHassSource } from '../../hass/context';
import { useAct, usePending, type Act } from '../../components/useAct';
import { domainOf, formatNumber } from '../../util';
import { Body, Headline, Line } from './parts';
import { can, dateWords, isGone, stateWords, timeWords } from './words';

// Dates, calendars, lists and timers: things whose state says little by itself.

const two = (n: number) => String(n).padStart(2, '0');

/** What the browser's own date or time box wants to hold. */
function boxValue(kind: 'date' | 'time' | 'both', state: string): string {
  if (kind === 'time') return /^\d\d:\d\d/.exec(state)?.[0] ?? '';
  if (kind === 'date') return /^\d{4}-\d\d-\d\d/.exec(state)?.[0] ?? '';
  const t = new Date(state.replace(' ', 'T'));
  return Number.isNaN(t.getTime()) ? '' : `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}T${two(t.getHours())}:${two(t.getMinutes())}`;
}

/** A day, a time of day, or both. */
export function DateTimeDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const domain = domainOf(e.entity_id);
  const helper = domain === 'input_datetime';
  const kind = helper ? (e.attributes.has_date ? (e.attributes.has_time ? 'both' : 'date') : 'time') : domain === 'datetime' ? 'both' : (domain as 'date' | 'time');
  const now = boxValue(kind, e.state);
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => setTyped(null), [now]);
  const value = typed ?? now;
  const save = () => {
    if (!value || value === now) return;
    const [date, time] = kind === 'both' ? value.split('T') : [value, value];
    if (helper) void act('input_datetime.set_datetime', { ...(kind !== 'time' ? { date } : {}), ...(kind !== 'date' ? { time: `${time}:00`.slice(0, 8) } : {}) });
    else void act(`${domain}.set_value`, kind === 'date' ? { date } : kind === 'time' ? { time: `${time}:00`.slice(0, 8) } : { datetime: new Date(value).toISOString() });
  };
  return (
    <Body e={e} problem={problem} more={{ omit: ['has_date', 'has_time', 'year', 'month', 'day', 'hour', 'minute', 'second', 'timestamp'], noHistory: true }}>
      <Headline e={e} words={isGone(e) ? undefined : kind === 'time' ? timeWords(e.state) : dateWords(e.state.replace(' ', 'T')) ?? undefined} sub={null} />
      {!isGone(e) && (
        <form className="sd-textline" onSubmit={(ev) => { ev.preventDefault(); save(); }}>
          <input
            className="sd-text"
            type={kind === 'both' ? 'datetime-local' : kind}
            aria-label={kind === 'time' ? 'New time' : kind === 'date' ? 'New date' : 'New date and time'}
            value={value}
            onChange={(ev) => setTyped(ev.target.value)}
          />
          <button type="submit" className="sh-pill is-strong" disabled={!value || value === now}>Save</button>
        </form>
      )}
    </Body>
  );
}

interface Event_ { start: string; end: string; summary?: string; location?: string }

/** "Today, 14:00", "Tomorrow", "Mon 4 Jan, 09:30". */
function eventTime(start: string): string {
  const all = !/[T ]\d\d:/.test(start);
  const t = new Date(all ? `${start}T12:00:00` : start.replace(' ', 'T'));
  if (Number.isNaN(t.getTime())) return '';
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const that = new Date(t); that.setHours(0, 0, 0, 0);
  const away = Math.round((that.getTime() - day.getTime()) / 86_400_000);
  const name = away === 0 ? 'Today' : away === 1 ? 'Tomorrow' : t.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return all ? name : `${name}, ${t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

/** What is on now, and the week ahead. */
export function CalendarDetail({ e }: { e: HassEntity }) {
  const source = useHassSource();
  const [events, setEvents] = useState<Event_[] | null>(null);
  const id = e.entity_id;
  useEffect(() => {
    let here = true;
    const end = new Date(Date.now() + 7 * 86_400_000).toISOString();
    source.connection?.sendMessagePromise<{ response?: Record<string, { events?: Event_[] }> }>({
      type: 'call_service', domain: 'calendar', service: 'get_events', service_data: { end_date_time: end }, target: { entity_id: id }, return_response: true,
    }).then((r) => { if (here) setEvents(r.response?.[id]?.events ?? []); }, () => { /* an older Home Assistant: the next event is in the state */ });
    return () => { here = false; };
  }, [source, id, e.last_updated]);
  const a = e.attributes;
  const next: Event_[] = a.message ? [{ summary: String(a.message), start: String(a.start_time ?? ''), end: '', location: String(a.location ?? '') }] : [];
  const list = events ?? next;
  const on = e.state === 'on';
  return (
    <Body e={e} more={{ omit: ['message', 'description', 'all_day', 'start_time', 'end_time', 'location', 'offset_reached'], noHistory: true, noChanges: true }}>
      <Headline e={e} words={isGone(e) ? undefined : on ? String(a.message ?? 'Busy now') : 'Nothing on now'} sub={on && a.location ? String(a.location) : null} />
      {!isGone(e) && (list.length > 0
        ? (
          <section className="sd-part">
            <h3>{events ? 'The next seven days' : 'Next'}</h3>
            <div className="sd-lines">{list.slice(0, 8).map((x, i) => <Line key={i} name={x.summary || 'Busy'} sub={x.location || undefined}><span className="sd-when">{eventTime(x.start)}</span></Line>)}</div>
            {list.length > 8 && <p className="sd-sub">And {list.length - 8} more</p>}
          </section>
        )
        : events && <p className="sd-sub">Nothing in the next seven days</p>)}
    </Body>
  );
}

interface Item { uid?: string; summary: string; status: string; due?: string }
const TODO = { CREATE: 1, UPDATE: 4 };

/** A to-do or shopping list: what is left, ticked off here. */
export function TodoDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const source = useHassSource();
  const [items, setItems] = useState<Item[] | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const id = e.entity_id;
  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    source.connection?.subscribeMessage<{ items?: Item[] }>((m) => setItems(m.items ?? []), { type: 'todo/item/subscribe', entity_id: id })
      .then((f) => { if (gone) void f(); else off = () => void f(); }, () => { /* an older Home Assistant */ });
    return () => { gone = true; off?.(); };
  }, [source, id]);
  const n = Number(e.state);
  const open = items?.filter((x) => x.status !== 'completed') ?? [];
  const done = (items?.length ?? 0) - open.length;
  const add = async () => {
    const item = box.current?.value.trim();
    if (item && await act('todo.add_item', { item }) && box.current) box.current.value = '';
  };
  return (
    <Body e={e} problem={problem} more={{ noHistory: true, noChanges: true }}>
      <Headline e={e} words={isGone(e) || !Number.isFinite(n) ? undefined : n ? `${n} to do` : 'Nothing to do'} sub={null} />
      {!isGone(e) && (
        <>
          {open.length > 0 && <div className="sd-todo">{open.slice(0, 40).map((x) => <Todo key={x.uid ?? x.summary} item={x} act={act} fixed={!can(e, TODO.UPDATE)} />)}</div>}
          {open.length > 40 && <p className="sd-sub">And {open.length - 40} more</p>}
          {can(e, TODO.CREATE) && (
            <form className="sd-textline" onSubmit={(ev) => { ev.preventDefault(); void add(); }}>
              <input ref={box} className="sd-text" type="text" aria-label="Something to add" placeholder="Add something" maxLength={255} autoComplete="off" />
              <button type="submit" className="sh-pill is-strong">Add</button>
            </form>
          )}
          {done > 0 && <p className="sd-sub">{done} done</p>}
        </>
      )}
    </Body>
  );
}

function Todo({ item, act, fixed }: { item: Item; act: Act; fixed: boolean }) {
  const [done, ask] = usePending(false);
  const tick = () => { if (!done) ask(true, act('todo.update_item', { item: item.uid ?? item.summary, status: 'completed' })); };
  const words = <><i aria-hidden>{done && <Check size={14} strokeWidth={3} />}</i><span>{item.summary}{item.due && <small>{eventTime(item.due)}</small>}</span></>;
  return fixed ? <div>{words}</div> : <button type="button" role="checkbox" aria-checked={done} onClick={tick}>{words}</button>;
}

const clock = (s: number): string => {
  const t = Math.max(0, Math.round(s));
  const [h, m] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60)];
  return h ? `${h}:${two(m)}:${two(t % 60)}` : `${m}:${two(t % 60)}`;
};
const seconds = (hms: unknown): number => String(hms ?? '').split(':').reduce((n, x) => n * 60 + Number(x), 0);

/** A timer that counts down, to start, pause and stop. */
export function TimerDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const active = e.state === 'active';
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => { if (!document.hidden) tick((n) => n + 1); }, 1000);
    return () => window.clearInterval(t);
  }, [active]);
  const left = active ? (Date.parse(String(e.attributes.finishes_at)) - Date.now()) / 1000 : seconds(e.attributes.remaining);
  const whole = clock(seconds(e.attributes.duration));
  return (
    <Body e={e} problem={problem} more={{ omit: ['duration', 'remaining', 'finishes_at', 'restore', 'last_transition'], noHistory: true }}>
      <Headline e={e} words={isGone(e) ? undefined : e.state === 'idle' ? 'Not running' : Number.isFinite(left) ? clock(left) : undefined} sub={isGone(e) ? undefined : e.state === 'idle' ? `Runs for ${whole}` : active ? `Left of ${whole}` : `Paused, of ${whole}`} />
      {!isGone(e) && (
        <div className="sd-buttons">
          {active
            ? <button type="button" className="sh-pill is-strong" onClick={() => void act('timer.pause')}>Pause</button>
            : <button type="button" className="sh-pill is-strong" onClick={() => void act('timer.start')}>{e.state === 'paused' ? 'Carry on' : 'Start'}</button>}
          {e.state !== 'idle' && <button type="button" className="sh-pill" onClick={() => void act('timer.cancel')}>Stop</button>}
        </div>
      )}
    </Body>
  );
}

export function CounterDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const n = Number(e.state);
  const a = e.attributes;
  return (
    <Body e={e} problem={problem} more={{ omit: ['initial', 'step', 'minimum', 'maximum'], noHistory: true }}>
      <Headline e={e} words={Number.isFinite(n) ? n.toLocaleString() : undefined} sub={null} />
      {!isGone(e) && (
        <Line name="Count">
          <div className="sh-step" role="group" aria-label="Count">
            <button type="button" aria-label="One less" disabled={a.minimum != null && n <= Number(a.minimum)} onClick={() => void act('counter.decrement')}><Minus size={16} /></button>
            <b aria-live="polite">{Number.isFinite(n) ? formatNumber(n) : stateWords(e)}</b>
            <button type="button" aria-label="One more" disabled={a.maximum != null && n >= Number(a.maximum)} onClick={() => void act('counter.increment')}><Plus size={16} /></button>
          </div>
        </Line>
      )}
      {!isGone(e) && <div className="sd-buttons"><button type="button" className="sh-pill" onClick={() => void act('counter.reset')}>Start again from {String(a.initial ?? 0)}</button></div>}
    </Body>
  );
}
