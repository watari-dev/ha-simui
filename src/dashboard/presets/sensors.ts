// The Sensors page: what needs a look, then the same thing measured in every room side by side.
// A room's own page already shows that room's readings, so this one answers "which room is the
// warmest?" and "is anything wet?". A long list shows its first six, and the rest on request.
import type { HassEntity } from '../../types';
import { byText, domainOf, friendly, stuck } from '../../util';
import { withoutRoom } from '../../home/names';
import { canMatter, OPENINGS } from '../rows/words';
import type { Block } from '../types';
import type { PresetContext, Surface } from './index';
import { blockId, isLive, isPrimary, isSum } from './index';

const OTHER = 'Other';
/** [title, kinds, the words of a name the title already says]. Kinds are in the order people ask for them. */
const KINDS: [string, string[], RegExp?][] = [
  ['Temperature', ['temperature'], /\s+temperature$/i],
  ['Humidity', ['humidity'], /\s+(relative )?humidity$/i],
  ['Air', ['carbon_dioxide', 'pm25', 'aqi', 'volatile_organic_compounds', 'volatile_organic_compounds_parts', 'pm10', 'pm1', 'nitrogen_dioxide', 'ozone', 'carbon_monoxide']],
  ['Water, smoke and gas', ['moisture', 'smoke', 'gas', 'carbon_monoxide'], /\s+(sensor|moisture|flood sensor flood)$/i],
  ['Doors and windows', [...OPENINGS, 'lock'], /\s+(contact sensor|contact|sensor)$/i],
  ['Motion', ['motion', 'occupancy', 'presence', 'moving', 'sound', 'vibration'], /\s+(motion|occupancy|presence)$/i],
  ['Light', ['illuminance'], /\s+illuminance$/i],
  ['Power', ['power', 'apparent_power', 'reactive_power', 'current', 'voltage', 'frequency', 'power_factor'], /\s+power$/i],
  ['Energy and water used', ['energy', 'water', 'energy_storage'], /\s+energy$/i],
  [OTHER, []],
];
const kindOf = (e: HassEntity): number => {
  const dc = String(e.attributes.device_class ?? '');
  // A plug that says "power is there" is no reading of how much.
  if (domainOf(e.entity_id) === 'binary_sensor' && dc === 'power') return KINDS.length - 1;
  if (domainOf(e.entity_id) === 'binary_sensor' && dc === 'carbon_monoxide') return KINDS.findIndex(([, kinds]) => kinds.includes('smoke'));
  const i = KINDS.findIndex(([, kinds]) => kinds.includes(dc));
  return i < 0 ? KINDS.length - 1 : i;
};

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

  const groups = KINDS.map((): HassEntity[] => []);
  for (const e of shown) groups[kindOf(e)].push(e);
  return {
    blocks: [
      {
        id: blockId('sensors-attention'), type: 'attention', title: 'Needs attention', span: 'full',
        entityIds: [...shown.filter((e) => !isSum(e)).map((e) => e.entity_id), ...watched], options: { offline: true },
      } as Block,
      ...groups.flatMap((of, k): Block[] => {
        if (!of.length) return [];
        const [title, kinds, said] = KINDS[k];
        const rooms = new Set<string>();
        const list = of.map((e) => ({ e, full: friendly(e), room: /^heuristic:/.test(areas?.[e.entity_id]?.areaId ?? '') ? '' : areas?.[e.entity_id]?.areaName ?? '', at: kinds.indexOf(String(e.attributes.device_class)) }))
          .sort((a, b) => Number(isLive(b.e)) - Number(isLive(a.e)) || a.at - b.at || byText(a.full, b.full))
          // One for each room first, then what is measured there again. Then the ones in no
          // room, like a forecast, and what is silent last.
          .map((x) => {
            const key = `${x.room} ${x.at}`;
            const again = !!x.room && rooms.has(key);
            rooms.add(key);
            return { ...x, place: !isLive(x.e) || stuck(x.e) ? 3 : !x.room ? 2 : Number(again) };
          })
          .sort((a, b) => a.place - b.place || a.at - b.at);
        const names = new Map<string, number>();
        const short = list.map(({ full, room }) => {
          const own = withoutRoom(full, room) || full;
          const name = (room && own === full ? `${room} ${full}` : full).replace(said ?? /$^/, '');
          names.set(name, (names.get(name) ?? 0) + 1);
          return name;
        });
        const tiles = Object.fromEntries(list.map(({ e, full }, i) => [e.entity_id, { name: names.get(short[i]) === 1 ? short[i] : full }]));
        return [{ id: blockId('sensors-kind', title), type: 'list', title, entityIds: list.map((x) => x.e.entity_id), tiles, span: 1, options: { limit: 6, lines: false } } as Block];
      }),
    ],
  };
}
