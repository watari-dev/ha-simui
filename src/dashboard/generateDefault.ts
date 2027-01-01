import type { Block, BlockSpan, DashboardConfig, Room } from './types';
import type { AreaMap, RegistryMeta } from './areas';
import { isPrimaryEntity } from './areas';
import type { HassEntities, HassEntity } from '../types';
import { byText, domainOf, friendly, uid } from '../util';

// Assign entities to rooms. Real HA area registry is preferred when embedded
// (the resolved AreaMap is passed in); absent that (dev/mock), fall back to
// name-keyword heuristics.
const ROOM_KEYWORDS: Array<[string, string]> = [
  ['living', 'Living Room'], ['kitchen', 'Kitchen'], ['bedroom', 'Bedroom'], ['bed_', 'Bedroom'],
  ['office', 'Office'], ['bath', 'Bathroom'], ['hall', 'Hallway'], ['garage', 'Garage'],
  ['outside', 'Outdoor'], ['outdoor', 'Outdoor'], ['garden', 'Garden'], ['backyard', 'Outdoor'],
];
const ALLOW = new Set(['light', 'climate', 'media_player', 'cover', 'lock', 'fan', 'switch', 'sensor', 'binary_sensor', 'humidifier', 'siren']);
const LONE = new Set(['camera', 'vacuum', 'lawn_mower', 'valve', 'water_heater', 'input_boolean']);
const ROOM_ORDER = ['Living Room', 'Kitchen', 'Bedroom', 'Office', 'Bathroom', 'Hallway', 'Garage', 'Outdoor', 'Garden', 'Home'];

function roomNameFor(e: HassEntity, areas?: AreaMap): string {
  // Prefer the real area registry when we have a join for this entity.
  const reg = areas?.[e.entity_id];
  if (reg) return reg.areaName;
  const hay = `${e.entity_id} ${friendly(e)}`.toLowerCase();
  for (const [kw, name] of ROOM_KEYWORDS) if (hay.includes(kw)) return name;
  return 'Home';
}

/** A real area_id when known, else null (heuristic rooms have none persisted). */
function roomAreaIdFor(e: HassEntity, areas?: AreaMap): string | null {
  const reg = areas?.[e.entity_id];
  return reg && !reg.areaId.startsWith('heuristic:') ? reg.areaId : null;
}

export function generateDefault(states: HassEntities, areas?: AreaMap, registry?: RegistryMeta): DashboardConfig {
  const byRoom = new Map<string, HassEntity[]>();
  const areaIdOf = new Map<string, string | null>();
  for (const e of Object.values(states)) {
    const d = domainOf(e.entity_id);
    // A real room is a room, even with nothing in it but a vacuum or a camera.
    const lone = LONE.has(d) && !!roomAreaIdFor(e, areas);
    if (!ALLOW.has(d) && !lone) continue;
    if (d === 'sensor' && !e.attributes.unit_of_measurement) continue;
    // Curation gate (TODO Tier A): never bucket diagnostic/config/hidden/disabled
    // or entity_id pattern noise into a room. Pattern-only when `registry` absent.
    if (!isPrimaryEntity(e.entity_id, e, registry?.[e.entity_id])) continue;
    const name = roomNameFor(e, areas);
    let arr = byRoom.get(name);
    if (!arr) { arr = []; byRoom.set(name, arr); }
    arr.push(e);
    // A device guessed into this room by its name must not hide that the room is real.
    if (!areaIdOf.get(name)) areaIdOf.set(name, roomAreaIdFor(e, areas));
  }

  const rooms: Room[] = [];
  for (const [name, ents] of byRoom) {
    const ofDomain = (d: string) =>
      ents.filter((e) => domainOf(e.entity_id) === d).sort((a, b) => byText(friendly(a), friendly(b)));
    const lights = ofDomain('light');
    const climates = ofDomain('climate');
    const medias = ofDomain('media_player');
    const covers = ofDomain('cover');
    const locks = ofDomain('lock');
    const switches = [...ofDomain('switch'), ...ofDomain('fan'), ...ofDomain('humidifier'), ...ofDomain('siren')];
    const sensors = [...ofDomain('sensor'), ...ofDomain('binary_sensor')];

    const blocks: Block[] = [];
    const add = (type: Block['type'], ids: string[], span: BlockSpan, title?: string) => {
      if (ids.length) blocks.push({ id: uid(), type, title, entityIds: ids, span });
    };

    if (climates.length) add('hero', [climates[0].entity_id], 2);
    add('group', lights.map((e) => e.entity_id), 2, 'Lighting');
    for (const m of medias) add('card', [m.entity_id], 2);
    if (climates.length > 1) add('list', climates.slice(1).map((e) => e.entity_id), 1, 'Climate');
    add('list', [...locks, ...covers].map((e) => e.entity_id), 1, 'Security & doors');
    add('group', switches.map((e) => e.entity_id), 1, 'Switches & fans');
    add('list', sensors.map((e) => e.entity_id), 1, 'Sensors');

    if (blocks.length || ents.some((e) => LONE.has(domainOf(e.entity_id)))) {
      const areaId = areaIdOf.get(name);
      // The area's own id, so an address still works after a reload. `other` is taken: devices without a room.
      rooms.push({ id: areaId && areaId !== 'other' ? areaId : uid(), name, areaId: areaId ?? null, blocks });
    }
  }

  rooms.sort((a, b) => {
    const ia = ROOM_ORDER.indexOf(a.name);
    const ib = ROOM_ORDER.indexOf(b.name);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name);
  });
  return { version: 3, rooms, overrides: {} };
}

const AUTO_TITLES = new Set(['Lighting', 'Climate', 'Security & doors', 'Switches & fans', 'Sensors']);

/** The blocks without what changes by itself: block ids, and device order (it follows their names). */
const shape = (r: Room, only?: Set<string>) => {
  const blocks = r.blocks
    .map((b) => ({ type: b.type, key: JSON.stringify([b.type, b.title ?? '', b.span, b.entityIds.filter((id) => !only || only.has(id)).sort()]), left: b.entityIds.some((id) => !only || only.has(id)) }))
    .filter((b) => b.left);
  // Players each have a card, in name order, so a new name moves them.
  const cards = blocks.filter((b) => b.type === 'card').map((b) => b.key).sort();
  return blocks.map((b) => (b.type === 'card' ? cards.shift() : b.key)).join('\n');
};

/** Whether a saved room is still what this file would make, i.e. nobody edited it. In doubt it counts as edited. */
function untouched(room: Room, now: Room | undefined): boolean {
  if (now) {
    const had = new Set(room.blocks.flatMap((b) => b.entityIds));
    const has = new Set(now.blocks.flatMap((b) => b.entityIds));
    // The same blocks in the same order, once devices that came or went are left out…
    if (shape(room, has) !== shape(now, had)) return false;
    // …and not many taken out by hand: a removed device is still in the home. Sensors say nothing
    // here: one new wall switch brings five of them, and which ones are shown has changed over time.
    const isSensor = (id: string) => /^(binary_)?sensor\./.test(id);
    const devices = [...has].filter((id) => !isSensor(id));
    if (has.size - devices.length > 4 && ![...has].some((id) => isSensor(id) && had.has(id))) return false; // the whole card
    const missing = (ids: Iterable<string>) => [...ids].filter((id) => !had.has(id)).length;
    return !had.size || missing(has) <= has.size / 4 || missing(devices) <= Math.max(1, devices.length / 4);
  }
  if (room.areaId) return false; // nothing to compare it with
  return room.blocks.every((b) => {
    if (b.type === 'hero') return b.entityIds.length === 1 && b.entityIds[0].startsWith('climate.');
    if (b.type === 'card') return b.entityIds.length === 1 && b.entityIds[0].startsWith('media_player.') && b.span === 2;
    return (b.type === 'group' || b.type === 'list') && AUTO_TITLES.has(b.title ?? '');
  });
}

/**
 * Bring a saved home up to date without touching what the user made. Rooms added in Home
 * Assistant since then are appended, and a room whose area was made again is joined to the new
 * one. Whether a room was edited is judged once, for homes saved before `custom` existed.
 * The same object comes back when there is nothing to do.
 */
export function addNewRooms(saved: DashboardConfig, fresh: DashboardConfig): DashboardConfig {
  const real = fresh.rooms.filter((r) => r.areaId);
  const used = new Set(saved.rooms.map((r) => r.areaId).filter(Boolean));
  const rooms = saved.rooms.map((r) => {
    let next = r;
    if (!r.areaId || !real.some((f) => f.areaId === r.areaId)) {
      const same = real.find((f) => !used.has(f.areaId) && f.name.toLowerCase() === r.name.toLowerCase());
      if (same) { next = { ...next, areaId: same.areaId }; used.add(same.areaId); }
    }
    if (r.custom === undefined) {
      const now = fresh.rooms.find((f) => (next.areaId ? f.areaId === next.areaId : f.name === r.name));
      next = { ...next, custom: !untouched(r, now) };
    }
    return next;
  });
  const added = real.filter((r) => !used.has(r.areaId)).map((r) => ({ ...r, custom: false }));
  if (!added.length && rooms.every((r, i) => r === saved.rooms[i])) return saved;
  return { ...saved, rooms: [...rooms, ...added] };
}
