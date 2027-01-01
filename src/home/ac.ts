// One air conditioner with a vent for each floor or room. No React here, so it can be tested.
//
// A zone is a vent, not a machine: opening one while the unit is off cools nothing, and a unit that
// runs against closed vents is bad for it. So a zone's button moves both.

import type { HassEntities, HassEntity } from '../types';
import { formatNumber, supportsFeature } from '../util';
import { MODE } from '../dashboard/detail/words';
import { isBlank } from './status';

const FEAT = { TARGET: 1, OFF: 128, ON: 256 };

export type Command = [service: string, id: string, data?: Record<string, unknown>];

export const isRunning = (e: HassEntity | undefined): boolean => !isBlank(e) && e!.state !== 'off';
/** The zones air can go to. Whether any does is up to the unit. */
export const openZones = (zones: string[], s: HassEntities): string[] => zones.filter((z) => isRunning(s[z]));

/** How a thermostat is turned on and off, if it can be. Older ones only change mode. */
export function power(e: HassEntity): { on: Command; off: Command } | null {
  const id = e.entity_id;
  const modes = (e.attributes.hvac_modes as string[] | undefined) ?? [];
  const first = ['heat_cool', 'auto', 'heat', 'cool'].find((m) => modes.includes(m)) ?? modes.find((m) => m !== 'off');
  if (supportsFeature(e, FEAT.ON) && supportsFeature(e, FEAT.OFF)) return { on: ['climate.turn_on', id], off: ['climate.turn_off', id] };
  return modes.includes('off') && first
    ? { on: ['climate.set_hvac_mode', id, { hvac_mode: first }], off: ['climate.set_hvac_mode', id, { hvac_mode: 'off' }] }
    : null;
}

const turn = (id: string, on: boolean, s: HassEntities): Command[] => {
  const p = s[id] && power(s[id]);
  return p ? [on ? p.on : p.off] : [];
};

/**
 * What pressing one zone means. Off: run the unit for this zone only. Running: open or close it, and
 * closing the last one stops the unit.
 */
export function pressZone(ac: string, zones: string[], zone: string, s: HassEntities): Command[] {
  const open = openZones(zones, s);
  if (!isRunning(s[ac])) {
    return [
      ...(open.includes(zone) ? [] : turn(zone, true, s)),
      ...open.filter((z) => z !== zone).flatMap((z) => turn(z, false, s)),
      ...turn(ac, true, s),
    ];
  }
  if (!open.includes(zone)) return turn(zone, true, s);
  return turn(open.length === 1 ? ac : zone, false, s);
}

/** What colour a thermostat works in. Between two temperatures it has none. */
export function tintOf(e: HassEntity): 'heat' | 'cool' | 'plain' | 'off' {
  if (e.state === 'off') return 'off';
  const doing = String(e.attributes.hvac_action ?? '') || e.state;
  return /_/.test(doing) ? 'plain' : /heat/.test(doing) ? 'heat' : /cool/.test(doing) ? 'cool' : 'plain';
}

/** Modes with a temperature to reach. */
export const aims = (e: HassEntity): boolean => !['off', 'fan_only', 'dry', 'unknown', 'unavailable'].includes(e.state);
const takes = (e: HassEntity | undefined): boolean => !!e && e.attributes.temperature != null && supportsFeature(e, FEAT.TARGET);

/**
 * Whose temperature the unit follows: its own, or a zone's. Some units hand it to the zone with the
 * thermostat, and then refuse one of their own.
 */
export function leader(ac: string, zones: string[], s: HassEntities): HassEntity | null {
  if (takes(s[ac])) return s[ac];
  const named = s[String(s[ac]?.attributes.control_zone_source ?? '')];
  if (takes(named)) return named!;
  const able = openZones(zones, s).map((z) => s[z]).filter(takes);
  return able.length === 1 ? able[0] : null;
}

/** "Ground Floor A/C" is the ground floor, on a button that sits in the A/C's own card. */
export const zoneName = (e: HassEntity | undefined, id: string): string =>
  String(e?.attributes.friendly_name ?? id.split('.')[1].replace(/_/g, ' ')).replace(/\s*\b(a\/?c|air ?con(ditioner|ditioning)?|zone|climate)$/i, '').trim() || 'Zone';

const listed = (names: string[]) => (names.length > 2 ? `${names.length} zones` : names.join(' and '));

/** "Cool, Level 1": the mode as it is set, and where the air goes. */
export function acWords(ac: string, zones: string[], s: HassEntities): string {
  const e = s[ac];
  if (!isRunning(e)) return e?.state === 'unknown' ? 'No report yet' : 'Off';
  const open = openZones(zones, s);
  const mode = MODE[e.state] ?? e.state;
  return open.length ? `${mode}, ${listed(open.map((z) => zoneName(s[z], z)))}` : `${mode}, but every vent is closed`;
}

/** For the sentence on top of a page: "Level 1 is set to 21°". */
export function acSay(ac: string, zones: string[], s: HassEntities): string {
  if (!isRunning(s[ac])) return '';
  const where = listed(openZones(zones, s).map((z) => zoneName(s[z], z)));
  const to = aims(s[ac]) ? leader(ac, zones, s) : null;
  if (!where) return 'The A/C is on';
  return to ? `The A/C is set to ${formatNumber(Number(to.attributes.temperature))}° for ${where}` : `The A/C is on for ${where}`;
}
