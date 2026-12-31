// What Home Assistant recorded, for the graphs. Statistics come first: they are small, and a
// row says its lowest and highest too. The full history is only for readings without them.

import { useEffect, useMemo, useState } from 'react';
import { useHassSource } from '../hass/context';
import type { HassSource } from '../types';
import { domainOf } from '../util';

/** Devices that measure something say it beside their state. */
const MEASURES: Record<string, string> = { climate: 'current_temperature', water_heater: 'current_temperature', humidifier: 'current_humidity' };

type Connection = NonNullable<HassSource['connection']>;

/** A value that holds until the next one. `null`: the device fell silent here. */
export interface Sample { t: number; v: number | null; lo?: number; hi?: number }
export interface Change { t: number; state: string }

/** `fine`: every 5 minutes, kept for about ten days. `hourly`: kept for good. `sums`: whole hours, then 5 minutes up to now. */
export type Detail = 'fine' | 'hourly' | 'sums';

interface StatRow { start: number | string; end: number | string; mean?: number | null; min?: number | null; max?: number | null }
interface Row { s?: string; state?: string; lu?: number; last_updated?: string | number; a?: Record<string, unknown>; attributes?: Record<string, unknown> }

const HOUR = 3_600_000;
export const toMs = (t: number | string | undefined) => (typeof t === 'number' ? (t < 1e12 ? t * 1000 : t) : Date.parse(t ?? ''));
/** Only what is a number and nothing else: "2026-12-31" is not 2026. */
const numberOf = (raw: unknown): number | null => {
  if (raw == null || String(raw).trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const statistics = (conn: Connection, ids: string[], from: number, to: number, period: '5minute' | 'hour') =>
  conn.sendMessagePromise<Record<string, StatRow[] | undefined>>({
    type: 'recorder/statistics_during_period', start_time: new Date(from).toISOString(), end_time: new Date(to).toISOString(),
    statistic_ids: ids, period, types: ['mean', 'min', 'max'],
  }).catch(() => ({} as Record<string, StatRow[] | undefined>)); // no recorder, or an old one

const rawRows = async (conn: Connection, ids: string[], from: number, to: number, attributes: boolean) =>
  (ids.length ? await conn.sendMessagePromise<Record<string, Row[] | undefined>>({
    type: 'history/history_during_period', start_time: new Date(from).toISOString(), end_time: new Date(to).toISOString(),
    entity_ids: ids, minimal_response: !attributes, no_attributes: !attributes, significant_changes_only: false,
  }) : null) ?? {};

/** Rows of averages as samples. Where a row is missing the device was silent, and the graph must not guess. */
export function fromStatistics(rows: StatRow[], to: number): Sample[] {
  const out: Sample[] = [];
  let end = NaN;
  for (const r of rows) {
    const t = toMs(r.start);
    if (r.mean == null || !Number.isFinite(t)) continue;
    if (t > end + 1000) out.push({ t: end, v: null });
    out.push({ t, v: r.mean, lo: r.min ?? r.mean, hi: r.max ?? r.mean });
    end = toMs(r.end);
  }
  // The newest rows are written a few minutes late.
  const last = rows[rows.length - 1];
  const length = last ? toMs(last.end) - toMs(last.start) : 0;
  if (out.length && end < to - length - 15 * 60_000) out.push({ t: end, v: null });
  return out;
}

async function numbers(conn: Connection, ids: string[], from: number, to: number, detail: Detail): Promise<Record<string, Sample[]>> {
  const out: Record<string, Sample[]> = {};
  const sensors = ids.filter((id) => !MEASURES[domainOf(id)]);
  if (sensors.length) {
    const hour = Math.floor(to / HOUR) * HOUR;
    const [main, tail] = await Promise.all([
      statistics(conn, sensors, from, to, detail === 'fine' ? '5minute' : 'hour'),
      detail === 'sums' ? statistics(conn, sensors, Math.max(from, hour - HOUR), to, '5minute') : null,
    ]);
    for (const id of sensors) {
      const rows = main[id] ?? [];
      const end = rows.length ? toMs(rows[rows.length - 1].end) : from;
      const pts = fromStatistics([...rows, ...(tail?.[id] ?? []).filter((r) => toMs(r.start) >= end)], to);
      if (pts.length) out[id] = pts;
    }
  }
  const rest = sensors.filter((id) => !out[id]);
  const [plain, measured] = await Promise.all([
    rawRows(conn, rest, from, to, false),
    rawRows(conn, ids.filter((id) => MEASURES[domainOf(id)]), from, to, true),
  ]);
  for (const [rows, attribute] of [[plain, false], [measured, true]] as const) {
    for (const id in rows) {
      const pts = (rows[id] ?? []).flatMap((r): Sample[] => {
        const t = toMs(r.lu ?? r.last_updated);
        const v = numberOf(attribute ? (r.a ?? r.attributes)?.[MEASURES[domainOf(id)]] : r.s ?? r.state);
        return Number.isFinite(t) ? [{ t, v }] : [];
      });
      if (pts.some((p) => p.v !== null)) out[id] = pts;
    }
  }
  return out;
}

async function changes(conn: Connection, ids: string[], from: number, to: number): Promise<Record<string, Change[]>> {
  const rows = await rawRows(conn, ids, from, to, false);
  return Object.fromEntries(ids.map((id) => [id, (rows[id] ?? []).flatMap((r): Change[] => {
    const t = toMs(r.lu ?? r.last_updated);
    const state = r.s ?? r.state;
    return Number.isFinite(t) && state != null ? [{ t, state }] : [];
  })]));
}

/** Two cards that ask the same thing at the same moment share one answer. */
const asked = new WeakMap<Connection, Map<string, { at: number; answer: Promise<unknown> }>>();
function once<T>(conn: Connection, key: string, ask: () => Promise<T>): Promise<T> {
  let all = asked.get(conn);
  if (!all) asked.set(conn, (all = new Map()));
  const now = Date.now();
  for (const [k, v] of all) if (now - v.at > 20_000) all.delete(k);
  const had = all.get(key);
  if (had) return had.answer as Promise<T>;
  const answer = ask();
  all.set(key, { at: now, answer });
  answer.catch(() => all.delete(key));
  return answer;
}

interface Answer<T> { data: Record<string, T[]>; ready: boolean }
const NONE = {};

function useAsk<T>(ids: string[], what: string, stamp: string, live: (c: Connection) => Promise<Record<string, T[]>>, sample: (id: string) => T[]): Answer<T> {
  const source = useHassSource();
  const conn = source.connection;
  const key = `${what}|${ids.join()}`;
  const [got, setGot] = useState<{ key: string; data: Record<string, T[]> }>({ key: '', data: NONE });
  useEffect(() => {
    if (!conn || !ids.length) return;
    let on = true;
    // A failed refresh leaves the last answer on screen.
    once(conn, `${key}|${stamp}`, () => live(conn)).then(
      (data) => { if (on) setGot({ key, data }); },
      () => { if (on) setGot((g) => (g.key === key ? g : { key, data: NONE })); },
    );
    return () => { on = false; };
  }, [conn, key, stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  const made = useMemo(() => (conn || !source.past ? NONE : Object.fromEntries(ids.map((id) => [id, sample(id)]))), [conn, source, key, stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!conn) return { data: made, ready: true };
  return { data: got.key === key ? got.data : NONE, ready: !ids.length || got.key === key };
}

/** The numbers of a few readings between two moments. */
export function useNumbers(ids: string[], from: number, to: number, detail: Detail): Answer<Sample> {
  const source = useHassSource();
  return useAsk<Sample>(ids, detail, `${from}|${Math.round(to / 60_000)}`, (c) => numbers(c, ids, from, to, detail),
    (id) => (source.past?.(id, from, to) ?? []).map((r) => ({ t: r.t, v: numberOf(r.state) })));
}

/** What a few devices did between two moments. `nudge` asks again when one of them changes now. */
export function useChanges(ids: string[], from: number, to: number, nudge: string): Answer<Change> {
  const source = useHassSource();
  return useAsk<Change>(ids, 'states', `${Math.round(to / 60_000)}|${nudge}`, (c) => changes(c, ids, from, to), (id) => source.past?.(id, from, to) ?? []);
}

/** The time, moved on every five minutes while somebody can see the page, and when they come back to it. */
export function useNow(minutes = 5): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const late = () => { if (document.visibilityState === 'visible') setNow((n) => (Date.now() - n >= minutes * 60_000 - 1000 ? Date.now() : n)); };
    const t = globalThis.setInterval(late, minutes * 60_000);
    document.addEventListener('visibilitychange', late);
    return () => { globalThis.clearInterval(t); document.removeEventListener('visibilitychange', late); };
  }, [minutes]);
  return now;
}

/** Midnight here, some days ago. By the calendar, so a day of 23 hours stays one day. */
export function midnight(now: number, daysAgo = 0): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo).getTime();
}
