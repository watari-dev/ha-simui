// The Sensors page: what needs a look, then every reading, room by room. A long list shows
// its first six, the ones people read most, and the rest on request.
import type { HassEntity } from '../../types';
import { byText, domainOf, friendly } from '../../util';
import { canMatter } from '../rows/words';
import type { Block } from '../types';
import type { PresetContext, Surface } from './index';
import { blockId, isLive, isPrimary, isSum } from './index';

const ORDER = ['temperature', 'humidity', 'carbon_dioxide', 'pm25', 'pm10', 'aqi', 'volatile_organic_compounds', 'illuminance', 'pressure', 'atmospheric_pressure'];

/** Comfort first, then doors and motion, then other numbers, with power and gone-quiet ones last. */
function place(e: HassEntity): number {
  const dc = String(e.attributes.device_class ?? '');
  const i = ORDER.indexOf(dc);
  const at = i >= 0 ? i : domainOf(e.entity_id) === 'binary_sensor' ? 20 : dc === 'power' || dc === 'energy' || dc === 'voltage' || dc === 'current' ? 40 : 30;
  return isLive(e) ? at : at + 100;
}

const ELSEWHERE = 'Elsewhere';

export function buildSensors({ states, areas, registry }: PresetContext): Surface {
  const shown: HassEntity[] = [];
  const watched: string[] = [];
  for (const id in states) {
    const d = domainOf(id);
    const e = states[id];
    const meta = registry?.[id];
    if (meta?.hidden || meta?.disabled) continue;
    const kind = d === 'binary_sensor' || (d === 'sensor' && e.attributes.unit_of_measurement != null);
    const battery = e.attributes.device_class === 'battery';
    if (kind && !battery && isPrimary(id, e, registry)) shown.push(e);
    // Home Assistant files batteries under diagnostics, but an empty one still matters.
    else if (kind && battery && canMatter(e)) watched.push(id);
  }
  if (!shown.length && !watched.length) return { blocks: [] };

  const rooms = new Map<string, HassEntity[]>();
  for (const e of shown) {
    const room = areas?.[e.entity_id]?.areaName ?? ELSEWHERE;
    const list = rooms.get(room);
    if (list) list.push(e); else rooms.set(room, [e]);
  }
  const names = [...rooms.keys()].sort((a, b) => Number(a === ELSEWHERE) - Number(b === ELSEWHERE) || byText(a, b));
  return {
    blocks: [
      {
        id: blockId('sensors-attention'), type: 'attention', title: 'Needs attention', span: 'full',
        entityIds: [...shown.filter((e) => !isSum(e)).map((e) => e.entity_id), ...watched], options: { offline: true },
      } as Block,
      ...names.map((title): Block => {
        const list = rooms.get(title)!.map((e) => ({ id: e.entity_id, at: place(e), name: friendly(e) }));
        list.sort((a, b) => a.at - b.at || byText(a.name, b.name));
        return { id: blockId('sensors-room', title), type: 'list', title, entityIds: list.map((x) => x.id), span: 1, options: { limit: 6, lines: false } } as Block;
      }),
    ],
  };
}
