// What must never move or make a noise from one stray tap: locks, alarms, sirens, valves,
// garages, gates and doors, and the switches, buttons and scripts that work them.

import type { HassEntities, HassEntity } from '../../types';
import type { HassAction } from '../../widgets/tileContract';
import { domainOf, friendly } from '../../util';

const SOFT = /blind|shade|curtain|awning|window|damper|sheer|blackout/i;
const words = (e: HassEntity) => `${friendly(e)} ${e.entity_id.replace(/[._]/g, ' ')}`;

/** What a group holds. Anything else holds nothing. */
export const membersOf = (e: HassEntity): string[] => {
  const ids = e.attributes.entity_id;
  return Array.isArray(ids) ? (ids as string[]) : [];
};

/** A cover you can walk or drive through, as opposed to a blind. With `states`, a group is one when anything in it is. */
export function isWayIn(e: HassEntity, states?: HassEntities): boolean {
  if (states && holds(e, states, (id, x) => domainOf(id) === 'cover' && !!x && isWayIn(x))) return true;
  const dc = String(e.attributes.device_class ?? '');
  if (/^(garage|gate|door)$/.test(dc)) return true;
  const name = words(e);
  if (SOFT.test(dc) || SOFT.test(name)) return false;
  // A roller shutter in front of a car is a garage door; in front of a patio door it is a blind.
  return /garage|\bgates?\b/i.test(name) || (!/shutter/i.test(`${dc} ${name}`) && /\bdoors?\b/i.test(name));
}

/** Whether anything in a group, or in a group inside it, passes. */
function holds(e: HassEntity, states: HassEntities, test: (id: string, e: HassEntity | undefined) => boolean, depth = 0): boolean {
  return depth < 4 && membersOf(e).some((id) => id !== e.entity_id
    && (test(id, states[id]) || (!!states[id] && holds(states[id], states, test, depth + 1))));
}

/** "Garage Door", "Front Gate Relay", "Door strike": a switch that lets someone in. Not "Garage Door Light". */
const OPENER = /\b((garage ?)?doors?|gates?|garage|opener|strike)( (switch|relay|control|opener|button|toggle|trigger|strike|release|latch|unlatch|open|lock|buzzer|\d+))*$/i;
const OPENS = /\b(open|unlock|release|toggle)\b.*\b(garage|gates?|doors?|locks?)\b|\b(disarm|unlock|unlatch)\b/i;
const PRESSED = new Set(['switch', 'input_boolean', 'button', 'input_button', 'script', 'automation']);
const soundsLike = (n: string) => !/fridge|freezer|oven|\bpet\b|doorbell/i.test(n) && (OPENER.test(n) || OPENS.test(n));

function worksADoor(id: string, e: HassEntity | undefined): boolean {
  if (!PRESSED.has(domainOf(id))) return false;
  const names = [id.slice(id.indexOf('.') + 1).replace(/_/g, ' '), ...(e ? [friendly(e)] : [])];
  return names.some(soundsLike);
}

export function isGuarded(id: string, states: HassEntities): boolean {
  const own = (x: string, e: HassEntity | undefined): boolean => {
    const d = domainOf(x);
    return d === 'lock' || d === 'alarm_control_panel' || d === 'valve' || d === 'siren'
      || (d === 'cover' && (!e || isWayIn(e))) || worksADoor(x, e);
  };
  const e = states[id];
  return own(id, e) || (!!e && holds(e, states, own));
}

const CALM = /^(lock\.lock|cover\.stop_cover|valve\.stop_valve)$/;
/** Services that can move anything they are pointed at. */
const REACHES = new Set(['cover', 'homeassistant', 'switch', 'input_boolean', 'button', 'input_button', 'script', 'group', 'scene', 'automation']);
/** Services with no device behind them: only their own name says what they do. */
const COMMANDS = /^(shell_command|rest_command|python_script|pyscript|mqtt|esphome|script)$/;

/** A tap somebody set up that would move one of those. Such a tap opens the sheet instead. */
export function isRisky(action: HassAction, id: string | undefined, states: HassEntities): boolean {
  if (action.action === 'toggle') return !!id && isGuarded(id, states);
  if (action.action !== 'call-service' || CALM.test(action.service)) return false;
  const domain = domainOf(action.service);
  if (['lock', 'valve', 'alarm_control_panel', 'siren'].includes(domain)) return true;
  if (COMMANDS.test(domain) && (isGuarded(action.service, states) || soundsLike(action.service.slice(domain.length + 1).replace(/_/g, ' ')))) return true; // script.open_garage
  if (!REACHES.has(domain)) return false;
  const pick = (from: unknown) => (from ?? {}) as Record<string, unknown>;
  // A whole room, floor or label: whatever is in it could be a door.
  const wide = [action.target, action.data].some((x) => Object.keys(pick(x)).some((k) => /^(area|floor|label|device)_id$/.test(k)));
  if (wide) return true;
  const named = [pick(action.target).entity_id, pick(action.data).entity_id].flatMap((x) => (x == null ? [] : Array.isArray(x) ? x : String(x).split(/\s*,\s*/))) as string[];
  return (named.length ? named : id ? [id] : []).some((x) => x === 'all' || isGuarded(x, states));
}
