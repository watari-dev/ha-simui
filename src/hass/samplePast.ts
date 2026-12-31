// A believable past for the sample home, so its graphs have something to say. Made from the
// clock and the device's name, so it is the same on every load. Never used in a real home.

import type { HassEntities, HassEntity } from '../types';
import { domainOf } from '../util';

const MIN = 60_000, STEP = 5 * MIN, DAY = 24 * 60 * MIN;

/** 0 to 1, always the same for the same words. */
export function chance(...words: (string | number)[]): number {
  let h = 2_166_136_261;
  for (const c of words.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16_777_619);
  h = Math.imul(h ^ (h >>> 15), 2_246_822_507);
  return ((h ^ (h >>> 13)) >>> 0) / 4_294_967_296;
}

const midnightOf = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const bump = (h: number, at: number, wide: number, high: number) => high * Math.exp(-(((h - at) / wide) ** 2));

interface Watts { solar: number; home: number; battery: number; grid: number; soc: number }
const days = new Map<number, Watts[]>();

/** One day of a home with panels and a battery, in watts, every five minutes. */
function dayOf(midnight: number): Watts[] {
  const had = days.get(midnight);
  if (had) return had;
  const r = (k: string) => chance(midnight, k);
  const sky = 0.55 + 0.45 * r('sky'), cloud = 10 + 5 * r('cloud');
  const out: Watts[] = [];
  let soc = 2.5; // kWh of 13.5
  for (let i = 0; i < 288; i++) {
    const h = i / 12;
    const sun = h > 5.7 && h < 19.6 ? Math.sin(((h - 5.7) / 13.9) * Math.PI) ** 1.35 : 0;
    const solar = 4600 * sky * sun * (1 - 0.4 * Math.exp(-(((h - cloud) / 0.5) ** 2)));
    const home = 380 + 70 * chance(midnight, i) + bump(h, 7.2 + r('up'), 0.6, 1700) + bump(h, 12.5, 0.5, 900 * r('noon')) + bump(h, 15.4, 0.9, 1500 * r('wash')) + bump(h, 18.6, 1.2, 2300);
    const spare = solar - home;
    const battery = spare > 0 ? -Math.min(spare, 3300, (13.5 - soc) * 12_000) : Math.min(-spare, 3300, Math.max(0, soc - 0.7) * 12_000);
    soc -= battery / 12_000;
    out.push({ solar, home, battery, grid: home - solar - battery, soc: (soc / 13.5) * 100 });
  }
  if (days.size > 80) days.clear();
  days.set(midnight, out);
  return out;
}
export function wattsAt(t: number): Watts {
  const m = midnightOf(t);
  return dayOf(m)[Math.min(287, Math.floor((t - m) / STEP))];
}

const wave = (id: string, t: number) => Math.sin(t / 3.1e6 + 9 * chance(id)) * 0.5 + Math.sin(t / 1.15e6 + 9 * chance(id, 2)) * 0.3 + Math.sin(t / 2.9e7 + 9 * chance(id, 3)) * 0.8;
const warmth = (id: string, t: number) => (/outside|outdoor/.test(id) ? 4.5 : 1 + 1.3 * chance(id)) * Math.sin(((t - midnightOf(t)) / DAY - 0.38) * 2 * Math.PI) + 0.35 * wave(id, t);

const POWER: [RegExp, keyof Watts][] = [[/(^|[._])solar(_|$)/, 'solar'], [/(^|[._])battery(_|$)/, 'battery'], [/(^|[._])(grid|site)(_|$)/, 'grid'], [/(^|[._])(home|house|load)(_|$)/, 'home']];

function valueAt(e: HassEntity, now: number): ((t: number) => number) | null {
  const id = e.entity_id;
  const raw = domainOf(id) === 'climate' || domainOf(id) === 'water_heater' ? e.attributes.current_temperature : domainOf(id) === 'humidifier' ? e.attributes.current_humidity : e.state;
  const n = raw == null || raw === '' ? NaN : Number(raw);
  if (!Number.isFinite(n)) return null;
  if (e.attributes.device_class === 'power') {
    const role = POWER.find(([rx]) => rx.test(id))?.[1];
    const per = e.attributes.unit_of_measurement === 'kW' ? 0.001 : 1;
    if (role) return (t) => wattsAt(t)[role] * per;
    const busy = (t: number) => n * (0.3 + 0.4 * Math.max(0, wave(id, t))) + (chance(id, Math.floor(t / 2.7e6)) > 0.88 ? 350 * chance(id, 'big') * per : 0);
    return (t) => (now - t < STEP ? n : Math.max(0, busy(t)));
  }
  if (domainOf(id) === 'climate' || e.attributes.device_class === 'temperature') {
    const size = String(e.attributes.unit_of_measurement).endsWith('F') ? 1.8 : 1;
    return (t) => n + size * (warmth(id, t) - warmth(id, now));
  }
  const floor = n >= 0 ? 0 : -Infinity;
  return (t) => Math.max(floor, n * (1 + 0.09 * (wave(id, t) - wave(id, now))));
}

const SIDES: Record<string, [on: string, off: string]> = { cover: ['open', 'closed'], lock: ['unlocked', 'locked'], media_player: ['playing', 'idle'], person: ['home', 'not_home'] };
const SWITCHED = /^(binary_sensor|cover|lock|light|switch|fan|input_boolean|media_player|person)$/;

/** Doors, motion, lamps: a few openings a day, between morning and night. */
function openings(e: HassEntity, from: number, to: number): { t: number; state: string }[] {
  const kind = domainOf(e.entity_id);
  const [on, off] = SIDES[kind] ?? ['on', 'off'];
  const lamp = kind === 'light' || kind === 'media_player';
  const often = /motion|occupancy/.test(String(e.attributes.device_class)) ? 22 : lamp ? 3 : 6;
  const out = [{ t: from, state: off }];
  const since = Math.min(to, Date.parse(e.last_changed) || to);
  for (let m = midnightOf(from); m < to; m = midnightOf(m + DAY + 6 * 60 * MIN)) {
    const n = Math.floor(chance(e.entity_id, 'often') * often);
    const starts = Array.from({ length: n }, (_, i) => m + (lamp ? 17 + 5 * chance(e.entity_id, m, i) : 6.5 + 15 * chance(e.entity_id, m, i)) * 60 * MIN).sort((a, b) => a - b);
    for (const [i, t] of starts.entries()) {
      const long = (lamp ? 80 : often < 9 && chance(e.entity_id, 'long') > 0.7 ? 130 : 4) * (0.4 + chance(e.entity_id, m, i, 'for')) * MIN;
      if (t > from && t + long < since - 20 * MIN && t > out[out.length - 1].t) out.push({ t, state: on }, { t: t + long, state: off });
    }
  }
  if (e.state !== out[out.length - 1].state) out.push({ t: Math.max(from, since), state: e.state });
  return out;
}

export function samplePast(states: HassEntities, id: string, from: number, to: number): { t: number; state: string }[] {
  const e = states[id];
  if (!e) return [];
  if (e.state === 'unavailable') return [{ t: from, state: 'unavailable' }];
  if (SWITCHED.test(domainOf(id))) return openings(e, from, to);
  const at = valueAt(e, to);
  if (!at) return [];
  const step = to - from > 10 * DAY ? 12 * STEP : STEP;
  return Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => ({ t: from + i * step, state: String(at(from + i * step)) }));
}
