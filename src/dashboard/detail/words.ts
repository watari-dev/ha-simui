import { isWayIn } from '../rows/guard';
import type { HassEntity } from '../../types';
import { domainOf, heldFor, prettyState } from '../../util';

// What a device is doing, in the words a person would use.

export const isGone = (e: HassEntity): boolean => e.state === 'unavailable';

/** Whether the device says it can do this. Never guess: a missing list means no. */
export const can = (e: HassEntity, bit: number): boolean => (Number(e.attributes.supported_features ?? 0) & bit) === bit;

/** Numbers as people read them: no false decimals, but 0.04 stays 0.04. */
export function reading(n: number): string {
  const size = Math.abs(n);
  const digits = size >= 100 || Number.isInteger(n) ? 0 : size >= 1 ? 1 : 2;
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

/** "21°", "54%", "1,850 W" */
export const withUnit = (value: string, unit: string): string =>
  !unit ? value : unit.startsWith('°') || unit === '%' ? `${value}${unit}` : `${value} ${unit}`;

const LOCK: Record<string, string> = { locked: 'Locked', unlocked: 'Unlocked', locking: 'Locking', unlocking: 'Unlocking', jammed: 'Jammed', open: 'Open', opening: 'Opening' };
const ALARM: Record<string, string> = {
  disarmed: 'Off', armed_home: 'On, home', armed_away: 'On, away', armed_night: 'On, night', armed_vacation: 'On, holiday',
  armed_custom_bypass: 'On, custom', triggered: 'Gone off', pending: 'About to go off', arming: 'Turning on', disarming: 'Turning off',
};
const PLAYER: Record<string, string> = { idle: 'Not playing', standby: 'Off', buffering: 'Loading' };
const ROBOT: Record<string, string> = { docked: 'On its dock', returning: 'Going back', idle: 'Waiting', error: 'Needs help' };
export const MODE: Record<string, string> = { off: 'Off', heat: 'Heat', cool: 'Cool', heat_cool: 'Heat or cool', auto: 'Auto', dry: 'Dry', fan_only: 'Fan' };
export const DOING: Record<string, string> = {
  heating: 'Heating', cooling: 'Cooling', drying: 'Drying', fan: 'Fan only', idle: 'Resting', preheating: 'Heating up', defrosting: 'Defrosting', off: 'Off',
};
const SKY: Record<string, string> = {
  partlycloudy: 'Partly cloudy', 'clear-night': 'Clear', 'lightning-rainy': 'Storm', lightning: 'Storm', 'windy-variant': 'Windy', pouring: 'Heavy rain',
  rainy: 'Rain', snowy: 'Snow', 'snowy-rainy': 'Sleet', exceptional: 'Unusual weather',
};
const BOOST: Record<string, string> = { eco: 'Eco', off: 'Off', electric: 'Electric', gas: 'Gas', heat_pump: 'Heat pump', high_demand: 'High demand', performance: 'Performance' };

/** What "on" and "off" mean for each kind of sensor. The third mark: "on" is bad news. */
const SENSES: Record<string, [on: string, off: string, bad?: 1]> = {
  battery: ['Battery low', 'Battery fine', 1], battery_charging: ['Charging', 'Not charging'], carbon_monoxide: ['Carbon monoxide found', 'Clear', 1],
  cold: ['Cold', 'Normal'], connectivity: ['Connected', 'Not connected'], door: ['Open', 'Closed'], garage_door: ['Open', 'Closed'], gas: ['Gas found', 'Clear', 1],
  heat: ['Hot', 'Normal'], light: ['Light', 'Dark'], lock: ['Unlocked', 'Locked', 1], moisture: ['Water found', 'Dry', 1], motion: ['Motion', 'No motion'],
  moving: ['Moving', 'Still'], occupancy: ['Someone here', 'Empty'], opening: ['Open', 'Closed'], plug: ['Plugged in', 'Unplugged'], power: ['Power on', 'No power'],
  presence: ['Home', 'Away'], problem: ['Problem', 'Fine', 1], running: ['Running', 'Not running'], safety: ['Unsafe', 'Safe', 1], smoke: ['Smoke found', 'Clear', 1],
  sound: ['Sound', 'Quiet'], tamper: ['Tampered with', 'Fine', 1], update: ['Update ready', 'Up to date'], vibration: ['Shaking', 'Still'], window: ['Open', 'Closed'],
};

/** "2026-12-31T09:00:00+00:00" as this person's calendar writes it. */
export function dateWords(state: string): string | null {
  const m = /^\d{4}-\d\d-\d\d([T ]\d\d:\d\d)?/.exec(state);
  // A day alone is read as noon, so no time zone can move it to the day before.
  const t = m ? Date.parse(m[1] ? state : `${state}T12:00:00`) : NaN;
  return Number.isFinite(t) ? new Date(t).toLocaleString([], m?.[1] ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }) : null;
}

/** "07:30:00" as this person's clock writes it. */
export function timeWords(state: string): string | undefined {
  const m = /^(\d\d):(\d\d)(:\d\d)?$/.exec(state);
  return m ? new Date(2000, 0, 1, Number(m[1]), Number(m[2])).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : undefined;
}

/** One state of a device in words. `state` may be an old one, from its history. */
export function stateWords(e: HassEntity, state: string = e.state): string {
  if (e.attributes.mode === 'password') return 'Hidden';
  if (state === 'unavailable') return 'Offline';
  // These hold the last time they were used.
  if (state === 'unknown') return /^(event|notify|conversation|tts|stt|wake_word)\./.test(e.entity_id) ? 'Not used yet' : 'Not known yet';
  const kind = String(e.attributes.device_class ?? '');
  switch (domainOf(e.entity_id)) {
    case 'lock': return LOCK[state] ?? prettyState(state);
    case 'alarm_control_panel': return ALARM[state] ?? prettyState(state);
    case 'media_player': return PLAYER[state] ?? prettyState(state);
    case 'vacuum': case 'lawn_mower': return ROBOT[state] ?? prettyState(state);
    case 'climate': return MODE[state] ?? prettyState(state);
    case 'water_heater': return BOOST[state] ?? prettyState(state);
    case 'weather': return SKY[state] ?? prettyState(state);
    case 'binary_sensor': { const s = SENSES[kind]; return s ? s[state === 'on' ? 0 : 1] : prettyState(state); }
    case 'person': case 'device_tracker': return state === 'not_home' ? 'Away' : prettyState(state);
    case 'update': return state === 'on' ? 'Update ready' : 'Up to date';
    case 'script': return state === 'on' ? 'Running' : 'Ready';
    case 'zone': { const n = Number(state); return n === 0 ? 'Nobody here' : n === 1 ? 'One person here' : Number.isFinite(n) ? `${n} people here` : prettyState(state); }
    case 'time': return timeWords(state) ?? prettyState(state);
    case 'siren': return state === 'on' ? 'Sounding' : 'Off';
    default: return dateWords(state) ?? prettyState(state);
  }
}

/** Under a headline that already says the state: "For 2 hours, by Anna". */
export function heldBy(e: HassEntity): string | null {
  const held = heldFor('', e.last_changed).trim().replace(/^f/, 'F');
  const by = e.attributes.changed_by;
  if (typeof by !== 'string' || !by) return held || null;
  return held ? `${held}, by ${by}` : `By ${by}`;
}

/** Red is for doors that are open and for alarms, nothing else. */
export function isHot(e: HassEntity, state: string = e.state): boolean {
  switch (domainOf(e.entity_id)) {
    case 'lock': return ['unlocked', 'unlocking', 'open', 'opening', 'jammed'].includes(state);
    case 'alarm_control_panel': return state === 'triggered' || state === 'pending';
    case 'cover': return isWayIn(e) && state === 'open';
    case 'siren': return state === 'on';
    case 'vacuum': case 'lawn_mower': return state === 'error';
    case 'binary_sensor': return state === 'on' && !!SENSES[String(e.attributes.device_class)]?.[2];
    default: return false;
  }
}

/** States that mean nothing is happening: the empty stretches of the day's strip. */
export const isQuiet = (state: string): boolean =>
  ['off', 'closed', 'locked', 'disarmed', 'idle', 'standby', 'docked', 'not_home', 'unavailable', 'unknown', 'paused', ''].includes(state);

/** Drop from every list of attributes: keys, tokens, pictures, exact places, and our own plumbing. */
const SECRET = /token|password|passcode|secret|credential|api_?key|_picture|authsig|latitude|longitude|gps/i;
const PLUMBING = new Set(['friendly_name', 'icon', 'supported_features', 'entity_id', 'device_class', 'state_class', 'attribution', 'restored', 'editable', 'code_format', 'assumed_state', 'temperature_unit']);

export function plainAttributes(e: HassEntity, omit: readonly string[]): [string, string][] {
  if (e.attributes.mode === 'password') return [];
  return Object.entries(e.attributes).flatMap(([k, v]): [string, string][] => {
    if (PLUMBING.has(k) || omit.includes(k) || SECRET.test(k) || v == null || v === '') return [];
    if (typeof v === 'string' && /token=|authsig=|access_token/i.test(v)) return [];
    if (Array.isArray(v)) {
      if (!v.length || v.some((x) => typeof x === 'object')) return [];
      return [[prettyState(k), v.length > 8 ? `${v.slice(0, 8).join(', ')} and ${v.length - 8} more` : v.join(', ')]];
    }
    if (typeof v === 'object') return [];
    return [[prettyState(k), typeof v === 'boolean' ? (v ? 'Yes' : 'No') : typeof v === 'number' ? reading(v) : String(v)]];
  });
}
