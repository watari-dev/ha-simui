// The few readings a room page starts with: one of each kind, the ones people feel first.

import type { HassEntity } from '../types';
import { byText, domainOf, friendly } from '../util';
import { lineName } from './names';

/** In reading order. Power is not here: what a socket uses says nothing about a room, and it is under Energy. */
const KINDS = ['temperature', 'humidity', 'carbon_dioxide', 'pm25', 'aqi', 'volatile_organic_compounds', 'illuminance', 'moisture', 'pressure'];
/** The temperature of a chip, a fridge or a pipe is not the room's. */
export const DEVICE_TEMP = /device_temp|cpu|gpu|chip|disk|nvme|board|switch|_ups|poe|fridge|freezer|oven|supply|return|water|battery|floor_temp|feels|dew/i;

/** An average first, then the one named after the room itself. */
export const ofRoom = (e: HassEntity, room: string): number => {
  const n = lineName(friendly(e), room, '');
  return /average/i.test(n) ? 0 : /^(temperature|humidity|)$/i.test(n) ? 1 : DEVICE_TEMP.test(e.entity_id) ? 3 : 2;
};

/** `sensors`: the best of each kind. `spare`: the same things measured again, by a fan or a plug. */
export function readingsOf(entities: HassEntity[], room: string, chosen: (string | null | undefined)[]): { sensors: string[]; spare: string[]; measures: string[] } {
  const found = entities.filter((e) => domainOf(e.entity_id) === 'sensor' && KINDS.includes(String(e.attributes.device_class)) && !/device_temp/.test(e.entity_id));
  const [sensors, spare, measures]: string[][] = [[], [], []];
  for (const kind of KINDS) {
    const of = found.filter((e) => e.attributes.device_class === kind)
      .sort((a, b) => Number(chosen.includes(b.entity_id)) - Number(chosen.includes(a.entity_id)) || ofRoom(a, room) - ofRoom(b, room) || byText(friendly(a), friendly(b)));
    if (of.length) measures.push(kind);
    of.forEach((e, i) => (i ? spare : sensors).push(e.entity_id));
  }
  spare.push(...entities.filter((e) => e.attributes.device_class === 'pm10').map((e) => e.entity_id));
  return { sensors, spare, measures };
}
