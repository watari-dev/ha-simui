// What the device picker lists: every device in the home, named, placed in its room and
// searchable. Pure, so a home with thousands of entities is prepared once.

import type { AreaMap, RegistryMeta } from '../dashboard/areas';
import { isPrimaryEntity } from '../dashboard/areas';
import type { HassEntities, HassEntity } from '../types';
import { byText, domainOf, formatNumber, friendly, prettyState } from '../util';

export interface Choice {
  id: string;
  name: string;
  room: string;
  kind: string;
  /** False for settings and diagnostics, which stay out of the way until asked for. */
  main: boolean;
  text: string;
}

const KINDS: [string, string[]][] = [
  ['Lights', ['light']],
  ['Switches', ['switch', 'input_boolean']],
  ['Climate', ['climate', 'fan', 'humidifier', 'water_heater']],
  ['Blinds', ['cover', 'valve']],
  ['Doors and motion', ['lock', 'binary_sensor', 'alarm_control_panel']],
  ['Music and TV', ['media_player', 'remote']],
  ['Cameras', ['camera']],
  ['Readings', ['sensor', 'number', 'input_number', 'weather']],
  ['Scenes', ['scene', 'script']],
];
export const KIND_NAMES = [...KINDS.map(([n]) => n), 'Other'];
const KIND_OF = new Map(KINDS.flatMap(([n, ds]) => ds.map((d) => [d, n] as const)));

export const NO_ROOM = 'No room';

export function choicesOf(states: HassEntities, areas?: AreaMap, registry?: RegistryMeta): Choice[] {
  return Object.values(states)
    .map((e) => {
      const name = friendly(e);
      const room = areas?.[e.entity_id]?.areaName ?? NO_ROOM;
      const kind = KIND_OF.get(domainOf(e.entity_id)) ?? 'Other';
      return { id: e.entity_id, name, room, kind, main: isPrimaryEntity(e.entity_id, e, registry?.[e.entity_id]), text: `${name} ${room} ${kind} ${e.entity_id}`.toLowerCase() };
    })
    .sort((a, b) => Number(a.room === NO_ROOM) - Number(b.room === NO_ROOM) || byText(a.room, b.room) || KIND_NAMES.indexOf(a.kind) - KIND_NAMES.indexOf(b.kind) || byText(a.name, b.name));
}

export interface Filter { q: string; kind: string | null; everything: boolean }

export function matching(all: Choice[], { q, kind, everything }: Filter): Choice[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((c) => (everything || c.main) && (!kind || c.kind === kind) && words.every((w) => c.text.includes(w)));
}

export const numeric = (e: HassEntity | undefined) => !!e && e.state !== '' && Number.isFinite(Number(e.state));

/** A sensor that is "on" says so in the words of what it watches. */
const SENSES: Record<string, [string, string]> = {
  door: ['Open', 'Closed'], garage_door: ['Open', 'Closed'], window: ['Open', 'Closed'], opening: ['Open', 'Closed'],
  lock: ['Unlocked', 'Locked'], motion: ['Motion', 'No motion'], occupancy: ['Someone there', 'Nobody there'], presence: ['Home', 'Away'],
  moisture: ['Wet', 'Dry'], smoke: ['Smoke', 'No smoke'], gas: ['Gas', 'No gas'], battery: ['Low', 'Fine'], problem: ['Problem', 'Fine'],
};

/** "21.4 °C", "On", "Offline". */
export function stateWords(e: HassEntity | undefined): string {
  if (!e || e.state === 'unavailable') return 'Offline';
  if (e.state === 'unknown') return 'No reading yet';
  const sense = domainOf(e.entity_id) === 'binary_sensor' && SENSES[String(e.attributes.device_class)];
  if (sense) return sense[e.state === 'on' ? 0 : 1];
  const unit = (e.attributes.unit_of_measurement as string | undefined) ?? '';
  return `${numeric(e) ? formatNumber(Number(e.state)) : prettyState(e.state)}${unit ? ` ${unit}` : ''}`;
}
