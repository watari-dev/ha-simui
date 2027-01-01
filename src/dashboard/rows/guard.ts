// What must never move or make a noise from one stray tap: locks, alarms, sirens, valves,
// garages, gates and doors, and the switches, buttons and scripts that work them. Nor may one
// tap cut the power to a fridge or a server.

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
const OPENS = /\b(open|unlock|release|toggle)\b.*\b(garage|gates?|doors?|locks?)\b|\b(disarm|unlock|unlatch)\b|öffnen|aufschlie|ouvrir|déverrouill|\b(abrir|aprire|apri|openen|ontgrendel\w*)\b/i;
const PRESSED = new Set(['switch', 'input_boolean', 'button', 'input_button', 'script', 'automation']);
/** Blinds open too, and let nobody in. */
const HARMLESS = /fridge|freezer|oven|\bpet\b|doorbell|roll(o|laden|läden)|jalousie|vorh[aä]ng|volets?|stores?\b|rideau|persiana|cortina|tapparell|tend[ae]\b|gordijn/i;
const soundsLike = (n: string) => !HARMLESS.test(n) && (OPENER.test(n) || OPENS.test(n));

function worksADoor(id: string, e: HassEntity | undefined): boolean {
  if (!PRESSED.has(domainOf(id))) return false;
  const names = [id.slice(id.indexOf('.') + 1).replace(/_/g, ' '), ...(e ? [friendly(e)] : [])];
  return names.some(soundsLike);
}

/** Cutting power to these does harm. The last lines are the same in other languages. */
const LEAVE_ALONE = new RegExp([
  /fridge|refrigerat|freezer|\bservers?\b|router|modem|\bnas\b|synology|\b(server|network) ?rack\b|\bbridge\b|\bups\b|homepod|\balarm(?! ?clock)|dish ?washer|washer|washing ?machine|(?<!hair ?)dryer/,
  /batter|\bpoe\b|gateway|\bhub\b|\bnetwork\b|\bwi-?fi\b|\baccess ?point\b|\binternet\b|\bnvr\b|raspberry ?pi|home ?assistant|\bsump\b|heat ?pump|boiler/,
  /aquarium|medical|cpap|\bcontroller\b|thermostat|izone/,
  /kühl|gefrier|waschm|trockner|spülm|spüler|frigo|réfrig|congél|congel|nevera|lavadora|lavavajil|lavatrice|lavastovig|koelkast|vriezer|vaatwas|wasmachine/,
  /kylskåp|frys|diskmaskin|tvättmaskin|lodówk|zmywark|pralk|lave-/,
].map((r) => r.source).join('|'), 'i');
/** "Fridge light", "Server LED 2": only a light. Not "Fridge and lights". */
const ONLY_A_LIGHT = /\b(lights?|lamps?|leds?)( \d+)?$/i;

/** The socket a fridge, a server or a dishwasher hangs on, by its name or by its id. */
export const feedsSomething = (e: HassEntity): boolean => {
  if (domainOf(e.entity_id) !== 'switch') return false;
  const name = friendly(e);
  if (ONLY_A_LIGHT.test(name) && !/\band\b|&|\+/i.test(name)) return false;
  // "Smart Wi-Fi Plug" is what the plug is, not what hangs on it.
  const what = (s: string) => (/plug|socket|outlet/i.test(s) ? s.replace(/wi-?fi/gi, '') : s);
  return LEAVE_ALONE.test(what(name)) || LEAVE_ALONE.test(what(e.entity_id.slice(7).replace(/_/g, ' ')));
};

export function isGuarded(id: string, states: HassEntities): boolean {
  const own = (x: string, e: HassEntity | undefined): boolean => {
    const d = domainOf(x);
    if (e && feedsSomething(e)) return true;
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
