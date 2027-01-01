// What a sensor says, in words a person would use, and how much it matters.

import type { HassEntities, HassEntity } from '../../types';
import { clamp, domainOf, formatNumber, prettyState, stuck } from '../../util';
import { isWayIn } from './guard';

/** [on, off] for each kind of on/off sensor. */
const WORDS: Record<string, [string, string]> = {
  door: ['Open', 'Closed'], window: ['Open', 'Closed'], garage_door: ['Open', 'Closed'], opening: ['Open', 'Closed'],
  lock: ['Unlocked', 'Locked'], moisture: ['Water found', 'Dry'], smoke: ['Smoke found', 'Clear'], gas: ['Gas found', 'Clear'],
  carbon_monoxide: ['Carbon monoxide found', 'Clear'], motion: ['Motion', 'Still'], occupancy: ['Someone here', 'Empty'],
  presence: ['Here', 'Away'], connectivity: ['Connected', 'Not connected'], problem: ['Problem', 'Fine'],
  running: ['Running', 'Stopped'], battery: ['Low', 'Fine'], battery_charging: ['Charging', 'Not charging'],
  plug: ['Plugged in', 'Unplugged'], safety: ['Not safe', 'Safe'], tamper: ['Tampered with', 'Fine'],
  vibration: ['Shaking', 'Still'], sound: ['Sound', 'Quiet'], heat: ['Hot', 'Normal'], cold: ['Cold', 'Normal'],
  light: ['Light', 'Dark'], update: ['Update ready', 'Up to date'], moving: ['Moving', 'Still'],
};

export const OPENINGS = new Set(['door', 'window', 'garage_door', 'opening']);
const DANGER = new Set(['smoke', 'gas', 'carbon_monoxide', 'moisture']);
const WRONG = new Set(['problem', 'safety', 'tamper']);
export const LOW_BATTERY = 20;

/** Whether `urgency` could ever have something to say about this one. */
export function canMatter(e: HassEntity): boolean {
  const d = domainOf(e.entity_id);
  const dc = String(e.attributes.device_class ?? '');
  if (d === 'binary_sensor') return DANGER.has(dc) || OPENINGS.has(dc) || WRONG.has(dc) || dc === 'lock' || dc === 'battery';
  return d === 'sensor' ? dc === 'battery' : d === 'lock' || d === 'cover' || d === 'alarm_control_panel';
}

/** 3 danger, 2 open or wrong, 1 low battery, 0 nothing to say. */
export function urgency(e: HassEntity | undefined): 0 | 1 | 2 | 3 {
  if (!e || e.state === 'unavailable' || e.state === 'unknown') return 0;
  const d = domainOf(e.entity_id);
  const dc = String(e.attributes.device_class ?? '');
  if (d === 'binary_sensor') {
    if (e.state !== 'on') return 0;
    return DANGER.has(dc) ? 3 : OPENINGS.has(dc) || WRONG.has(dc) || dc === 'lock' ? 2 : dc === 'battery' ? 1 : 0;
  }
  if (d === 'sensor') {
    const n = Number(e.state);
    return dc === 'battery' && e.attributes.unit_of_measurement === '%' && e.state !== '' && n <= LOW_BATTERY ? 1 : 0;
  }
  if (d === 'lock') return ['unlocked', 'open', 'opening', 'jammed'].includes(e.state) ? 2 : 0;
  if (d === 'cover') return isWayIn(e) && e.state !== 'closed' ? 2 : 0;
  if (d === 'alarm_control_panel') return e.state === 'triggered' ? 3 : 0;
  return 0;
}

/** The ones that need a look, worst first. */
export function attentionIds(states: HassEntities, ids: string[]): string[] {
  return ids.map((id) => [id, urgency(states[id])] as const).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

export const isNumber = (e: HassEntity): boolean => e.state.trim() !== '' && Number.isFinite(Number(e.state));

function when(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return prettyState(iso);
  const mins = Math.round((t - Date.now()) / 60000);
  const n = Math.abs(mins);
  const long = n < 60 ? `${n} min` : n < 48 * 60 ? `${Math.round(n / 60)} h` : `${Math.round(n / 1440)} days`;
  return n < 1 ? 'Now' : mins > 0 ? `In ${long}` : `${long} ago`;
}

/** A value and its unit, ready to show: 1850 W reads "1.9 kW", and 17992 GB "18 TB". */
export function reading(e: HassEntity): { value: string; unit: string } {
  const dc = String(e.attributes.device_class ?? '');
  if (e.attributes.mode === 'password') return { value: 'Hidden', unit: '' };
  if (e.state === 'unknown') return { value: 'No report yet', unit: '' };
  if (e.state === 'unavailable') return { value: 'Offline', unit: '' };
  if (domainOf(e.entity_id) === 'binary_sensor') {
    const w = WORDS[dc];
    // "Animal detected: Off" is an odd way to say no.
    const asks = !w && /\b(detected|healthy|enabled|active|online|available|ready|is \w+)$/i.test(String(e.attributes.friendly_name ?? ''));
    return { value: w ? w[e.state === 'on' ? 0 : 1] : asks ? (e.state === 'on' ? 'Yes' : 'No') : prettyState(e.state), unit: '' };
  }
  // Some integrations write a time and do not say that it is one.
  if (dc === 'timestamp' || /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(e.state)) {
    const said = when(e.state);
    return { value: /up ?time/i.test(`${e.entity_id} ${e.attributes.friendly_name ?? ''}`) ? said.replace(/ ago$/, '') : said, unit: '' };
  }
  if (stuck(e)) return { value: 'Check the sensor', unit: '' };
  if (!isNumber(e)) return { value: prettyState(e.state), unit: '' };
  let n = Number(e.state);
  let unit = String(e.attributes.unit_of_measurement ?? '');
  if (unit === 'W' && Math.abs(n) >= 1000) { n /= 1000; unit = 'kW'; }
  if (unit === 'GB' && Math.abs(n) >= 1000) { n /= 1000; unit = 'TB'; }
  const small = Math.abs(n) > 0 && Math.abs(n) < 1;
  return { value: small ? String(Number(n.toFixed(2))) : Math.abs(n) >= 1000 ? Math.round(n).toLocaleString() : formatNumber(n), unit: unit.startsWith('°') || unit === '%' || !unit ? unit : ` ${unit}` };
}

/** How full something is, for processors, memory and disks. */
export function fullness(e: HassEntity): number | null {
  if (e.attributes.unit_of_measurement !== '%' || e.attributes.device_class || !isNumber(e)) return null;
  const name = `${e.entity_id} ${e.attributes.friendly_name ?? ''}`;
  if (/\b(free|available|remaining|left|idle)\b/i.test(name.replace(/_/g, ' '))) return null; // a lot of it is good news
  return /cpu|processor|memory|\bram\b|disk|storage|pool|used|usage|load/i.test(name)
    ? clamp(Number(e.state), 0, 100) : null;
}
