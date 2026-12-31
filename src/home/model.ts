// What Home shows: floors, then rooms, then a few lines per room.
//
// Built from the area registry and the entity list, and rebuilt only when an entity is
// added or removed. Values never enter the model: each row subscribes to its own.

import type { HassEntities, HassEntity } from '../types';
import type { RawRegistry } from '../dashboard/areas';
import { heuristicAreas, isPrimaryEntity } from '../dashboard/areas';
import { energyRoles } from '../dashboard/presets/power';
import type { Room } from '../dashboard/types';
import { feedsSomething, isWayIn, membersOf } from '../dashboard/rows/guard';
import { byText, domainOf, friendly } from '../util';
import { camerasOf, type CameraInfo } from '../camera/list';
import { atOnce } from '../inSteps';
import { arranged } from './arranged';
import { curate, leavesOf } from './curate';
import { isStatusLight, lineName, stem, whichOne, withoutRoom } from './names';

export type LineKind =
  | 'light' | 'climate' | 'air' | 'lock' | 'contact' | 'cover' | 'garage' | 'fan' | 'robot' | 'valve' | 'switch' | 'media' | 'camera'
  | 'alarm' | 'energy' | 'appliance'; // whole home only

export interface Line {
  key: string;
  kind: LineKind;
  name: string;
  ids: string[];
  /** Kept off Home, but listed on the room's own page and under Switches. */
  quiet?: boolean;
}

export interface HomeRoom {
  id: string; // the dashboard config's room id
  name: string;
  floorId: string | null;
  lines: Line[];
  /** Candidate room temperatures, best first. */
  temperatures: string[];
  /** Ordinary readings, for the room page. */
  sensors: string[];
  hidden: boolean;
  hiddenLines: string[];
  cameras: CameraInfo[];
  /** Devices without a room, in a home that uses rooms: one quiet link, not a card. */
  aside?: boolean;
}

export interface HomeFloor {
  id: string | null;
  name: string | null;
  climate: Line[];
  rooms: HomeRoom[];
}

export interface HomeModel {
  floors: HomeFloor[];
  /** Things that belong to the whole home, not to one room. */
  house: Line[];
  /** Every camera, in room order. Hidden ones too: Security shows them. */
  cameras: CameraInfo[];
  weather: string | null;
  /** Entities whose state can become the headline. */
  watch: { smoke: string[]; water: string[]; alarms: string[]; batteries: string[] };
}

/** Which kinds each tab shows. `rooms` shows everything the room cap allows. */
export const TABS: Record<string, LineKind[]> = {
  lights: ['light'],
  climate: ['climate', 'air', 'fan'],
  blinds: ['cover', 'garage'],
  media: ['media'],
  security: ['lock', 'garage', 'contact'], // cameras have their own wall there
  switches: ['switch', 'valve', 'robot'],
};

const ORDER: LineKind[] = ['light', 'climate', 'lock', 'contact', 'garage', 'cover', 'fan', 'air', 'robot', 'valve', 'switch', 'media', 'camera'];
const OPENINGS = new Set(['door', 'window', 'garage_door', 'opening']);

/** Speakers built into other hardware, and browser tabs. */
const NOT_A_PLAYER = /camera|doorbell|browser_mod|\bconnect aux\b|this browser/i;
const byName = (a: HassEntity, b: HassEntity) => byText(friendly(a), friendly(b));

interface Ctx {
  states: HassEntities;
  registry: RawRegistry | null;
}

const single = (kind: LineKind, e: HassEntity, room: string, fallback: string): Line => ({
  key: e.entity_id,
  kind,
  name: lineName(friendly(e), room, fallback),
  ids: [e.entity_id],
});

/** "Front Door Lock" is the front door: the bolt beside it already says lock. */
const lockLine = (e: HassEntity, room: string): Line => {
  const l = single('lock', e, room, 'Door');
  return { ...l, name: l.name.replace(/\s+lock$/i, '') };
};

/** The same speaker seen by two integrations is one line. The row picks the live one. */
function players(list: HassEntity[], room: string): Line[] {
  const found = new Map<string, HassEntity[]>();
  for (const e of list) {
    if (NOT_A_PLAYER.test(`${e.entity_id} ${friendly(e)}`)) continue;
    const kind = stem(friendly(e).replace(/\((ma|roon|airplay|cast)\)/gi, ''), room);
    const k = `${kind.replace(/\bspeaker\b|\bsystem\b/g, '').trim()} ${whichOne(withoutRoom(friendly(e), room))}`;
    found.set(k, [...(found.get(k) ?? []), e]);
  }
  // All of them, on or off: a TV that is off now must still be here when it comes on.
  return [...found.values()].map((es) => ({ ...single('media', es[0], room, 'Speaker'), ids: es.map((e) => e.entity_id) }));
}

/**
 * Every line a room could show, in reading order. `deviceOf` tells a socket apart from
 * a device's own settings: a fan that also exposes "Night mode" as a switch.
 */
export function roomLines(
  entities: HassEntity[], room: string, states: HassEntities, deviceOf: (id: string) => string | null = () => null,
): Line[] {
  const groups = new Map<string, HassEntity[]>();
  for (const e of entities) { const d = domainOf(e.entity_id); const g = groups.get(d); if (g) g.push(e); else groups.set(d, [e]); }
  const sorted = new Map<string, HassEntity[]>();
  const of = (d: string) => { let g = sorted.get(d); if (!g) { g = (groups.get(d) ?? []).sort(byName); sorted.set(d, g); } return g; };
  const lines: Line[] = [];

  const lights = of('light').filter((e) => !isStatusLight(friendly(e)));
  lines.push(...curate(lights, states, room, 'Lights').map((c) => ({ ...c, kind: 'light' as const })));

  const covers = of('cover');
  // Anything a person or a car can come through opens with a slide, never with a tap.
  const garage = covers.filter((e) => isWayIn(e, states));
  for (const e of garage) {
    // "All covers", blinds and a garage door together: careful, and off Home. Each one is there by itself.
    const mixed = membersOf(e).some((id) => states[id] && !isWayIn(states[id], states));
    lines.push({ ...single('garage', e, room, 'Door'), ...(mixed && { quiet: true }) });
  }
  const blinds = covers.filter((e) => !garage.includes(e));
  const word = blinds.every((e) => /window|awning/.test(String(e.attributes.device_class ?? ''))) ? 'Window' : 'Blinds';
  lines.push(...curate(blinds, states, room, word).map((c) => ({ ...c, kind: 'cover' as const })));

  for (const e of of('climate')) lines.push(single('climate', e, room, 'Heating'));
  for (const e of of('lock')) lines.push(lockLine(e, room));
  for (const e of of('fan')) lines.push(single('fan', e, room, 'Fan'));
  for (const e of of('humidifier')) lines.push(single('air', e, room, 'Humidifier'));
  for (const e of of('water_heater')) lines.push(single('air', e, room, 'Hot water'));
  for (const e of of('vacuum')) lines.push(single('robot', e, room, 'Vacuum'));
  for (const e of of('lawn_mower')) lines.push(single('robot', e, room, 'Mower'));
  for (const e of of('valve')) lines.push(single('valve', e, room, 'Water'));
  for (const e of of('camera')) lines.push(single('camera', e, room, 'Camera'));
  lines.push(...players(of('media_player'), room));

  // A garage door's own contact sensor says nothing its door line doesn't.
  const contacts = new Map<string, Line>();
  const garageSensors = of('binary_sensor').filter((e) => e.attributes.device_class === 'garage_door').length;
  for (const e of of('binary_sensor')) {
    const dc = String(e.attributes.device_class ?? '');
    if (!OPENINGS.has(dc)) continue;
    const d = deviceOf(e.entity_id);
    if (dc === 'garage_door' && ((d && garage.some((g) => deviceOf(g.entity_id) === d)) || (garage.length === 1 && garageSensors === 1))) continue;
    const l = single('contact', e, room, dc === 'window' ? 'Window' : 'Door');
    const name = l.name.replace(/\s*\b(contact|position|open(ing)?)?\s*sensor\b/i, '').replace(/\s+lock( door)?$/i, '') || 'Door';
    // Two sensors on one door are one door: open if either says so.
    const twin = contacts.get(name);
    if (twin) { twin.ids.push(e.entity_id); continue; }
    contacts.set(name, { ...l, name });
  }
  // Beside a lock of the same name it would read as the same line twice.
  const locks = new Set(lines.filter((l) => l.kind === 'lock').map((l) => l.name));
  lines.push(...[...contacts.values()].map((l) => (locks.has(l.name) ? { ...l, name: `${l.name} sensor` } : l)));

  // A plug that powers something already listed is that thing's plumbing.
  const flat = (n: string) => stem(n, room).replace(/ /g, '');
  const listed = new Set(lines.map((l) => flat(l.name)));
  const onDevice = new Map<string, number>();
  // A fan's own switches are its settings. A light or a blind can share a relay board with real ones.
  const hosts = new Set(lines.filter((l) => !/^(light|cover|garage|contact)$/.test(l.kind)).flatMap((l) => l.ids.map(deviceOf)));
  const boards = new Set(lines.flatMap((l) => l.ids.map(deviceOf)));
  for (const e of of('switch')) {
    const d = deviceOf(e.entity_id);
    if (d) onDevice.set(d, (onDevice.get(d) ?? 0) + 1);
  }
  for (const e of of('switch')) {
    const name = friendly(e);
    const d = deviceOf(e.entity_id);
    const socket = e.attributes.device_class === 'outlet';
    const many = onDevice.get(d ?? '') ?? 0;
    if (!socket && d && (hosts.has(d) || many > (room ? 16 : 2))) continue; // dozens on one device are rules or ports
    if (listed.has(flat(name.replace(/\s*power$/i, '')))) continue;
    const l = single('switch', e, room, 'Switch');
    lines.push(feedsSomething(e) || (!socket && d && (many > 2 || boards.has(d))) ? { ...l, quiet: true } : l);
  }

  // Helpers someone put in a room on purpose. A siren is there, but not one tap away.
  for (const e of of('input_boolean')) lines.push(single('switch', e, room, 'Switch'));
  for (const e of of('siren')) lines.push({ ...single('switch', e, room, 'Siren'), quiet: true });

  return lines.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

const DEVICE_TEMP = /device_temp|cpu|gpu|chip|disk|nvme|board|switch|_ups|poe|fridge|freezer|oven|supply|return|water|battery|floor_temp|feels|dew/i;

function temperatureCandidates(entities: HassEntity[], room: string, chosen?: string | null): string[] {
  const temps = entities.filter(
    (e) => domainOf(e.entity_id) === 'sensor' && e.attributes.device_class === 'temperature' && !DEVICE_TEMP.test(e.entity_id),
  );
  const score = (e: HassEntity) => {
    const n = lineName(friendly(e), room, '');
    return /average/i.test(n) ? 0 : /^temperature$/i.test(n) ? 1 : 2;
  };
  temps.sort((a, b) => score(a) - score(b));
  const climates = entities.filter((e) => domainOf(e.entity_id) === 'climate');
  return [...new Set([...(chosen ? [chosen] : []), ...temps.map((e) => e.entity_id), ...climates.map((e) => e.entity_id)])];
}

/** The three numbers that sum up a home's energy: use, sun and battery. */
function energyLine(primary: HassEntity[]): Line | null {
  const { load, solar, soc } = energyRoles(primary);
  return load ? { key: load.entity_id, kind: 'energy', name: 'Energy', ids: [load.entity_id, solar?.entity_id ?? '', soc?.entity_id ?? ''] } : null;
}

/** Washers and dryers that tell how long they have left. Shown only while they run. */
function applianceLines(primary: HassEntity[]): Line[] {
  const found = new Map<string, Line>();
  for (const e of primary) {
    const n = friendly(e);
    const m = domainOf(e.entity_id) === 'sensor' && /remaining/i.test(n) && n.match(/washing machine|dish\s?washer|washer|dryer/i);
    if (!m) continue;
    const name = /^wash/i.test(m[0]) ? 'Washing machine' : /^dish/i.test(m[0]) ? 'Dishwasher' : 'Dryer';
    const had = found.get(name);
    if (had) had.ids.push(e.entity_id);
    else found.set(name, { key: `appliance:${name}`, kind: 'appliance', name, ids: [e.entity_id] });
  }
  return [...found.values()];
}

const READING = new Set(['temperature', 'humidity', 'illuminance', 'carbon_dioxide', 'pm25', 'pm10', 'aqi', 'volatile_organic_compounds', 'power', 'moisture', 'pressure']);

const GUARDS = new Set(['door', 'window', 'garage_door', 'opening', 'motion', 'occupancy', 'presence', 'smoke', 'carbon_monoxide', 'gas', 'moisture', 'vibration']);

/** The room for devices that Home Assistant has in no area. */
export const OTHER = 'other';

export const buildHome = (rooms: Room[], ctx: Ctx): HomeModel => atOnce(homeSteps(rooms, ctx));

/** The same, with places to pause: a big home is a lot to look through while the panel starts. */
export function* homeSteps(rooms: Room[], ctx: Ctx): Generator<void, HomeModel> {
  const { states, registry } = ctx;
  const meta = new Map(registry?.entities.map((e) => [e.entity_id, e]));
  const device = new Map(registry?.devices.map((d) => [d.id, d.area_id]));
  const fallback = registry ? null : heuristicAreas(states);
  yield;

  const primary: HassEntity[] = Object.values(states).filter((e) => {
    const m = meta.get(e.entity_id);
    return isPrimaryEntity(e.entity_id, e, m && {
      entityCategory: m.entity_category ?? null, hidden: m.hidden_by != null, disabled: m.disabled_by != null,
    });
  });

  yield;
  // entity → area
  const inArea = new Map<string, HassEntity[]>();
  const loose: HassEntity[] = [];
  for (const e of primary) {
    const m = meta.get(e.entity_id);
    const area = registry
      ? m?.area_id ?? (m?.device_id ? device.get(m.device_id) : null) ?? null
      : fallback?.[e.entity_id]?.areaName ?? null;
    if (!area) { loose.push(e); continue; }
    const list = inArea.get(area);
    if (list) list.push(e); else inArea.set(area, [e]);
  }

  const looseIds = new Set(loose.map((e) => e.entity_id));
  const deviceOf = (id: string) => meta.get(id)?.device_id ?? null;
  // A car locks too, and it is not one of the house's doors. Only what moves by satellite is a car:
  // a router's tracker can sit on the same device as a door lock with Wi-Fi.
  const roaming = new Set(Object.keys(states).filter((id) => id.startsWith('device_tracker.') && states[id].attributes.source_type === 'gps').map(deviceOf));
  const isCar = (id: string) => domainOf(id) === 'lock' && !!deviceOf(id) && roaming.has(deviceOf(id));
  const wholeHouse: HassEntity[] = [];
  const areas = new Map(registry?.areas.map((a) => [a.area_id, a]));
  yield;
  const homeRooms: HomeRoom[] = [];
  for (const r of rooms) {
    if (r.id === OTHER) continue;
    const area = r.areaId ? areas.get(r.areaId) : [...areas.values()].find((a) => a.name === r.name);
    const name = area?.name ?? r.name;
    let entities = inArea.get(area?.area_id ?? r.name);
    if (!entities && area) entities = []; // everything in it has moved out
    if (!entities) {
      const ids = new Set(r.blocks.flatMap((b) => b.entityIds));
      // Unassigned things guessed into a room by name. "All Lights" and other groups of
      // rooms are not in a room, and neither are loose settings.
      entities = primary.filter((e) => ids.has(e.entity_id)
        && !(registry && (!looseIds.has(e.entity_id) || e.attributes.entity_id || domainOf(e.entity_id) === 'switch')));
    }
    // "Home" is the bucket for things without a room; they go to the whole-home card.
    if (!area && r.name === 'Home') {
      if (!registry) loose.push(...entities); // with a registry they are in `loose` already
      entities = [];
    }
    // A controller on the wall that runs the whole house is not that hallway's heating.
    const house = (e: HassEntity) => domainOf(e.entity_id) === 'climate' && /\b(house|whole home)\b/i.test(friendly(e));
    if (entities.some(house)) {
      wholeHouse.push(...entities.filter(house));
      entities = entities.filter((e) => !house(e));
    }
    homeRooms.push(arranged(r, {
      id: r.id,
      name,
      floorId: area?.floor_id ?? null,
      lines: roomLines(entities, name, states, deviceOf).map((l) => (l.kind === 'lock' && l.ids.every(isCar) ? { ...l, quiet: true } : l)),
      temperatures: temperatureCandidates(entities, name, area?.temperature_entity_id),
      sensors: entities
        .filter((e) => domainOf(e.entity_id) === 'sensor' && READING.has(String(e.attributes.device_class)) && !/device_temp/.test(e.entity_id))
        .sort(byName)
        .map((e) => e.entity_id),
      hidden: r.hidden ?? false,
      hiddenLines: r.hiddenLines ?? [],
      cameras: [] as CameraInfo[],
    }));
    yield;
  }
  const cameras = camerasOf(
    primary.filter((e) => domainOf(e.entity_id) === 'camera').sort(byName), states, registry, homeRooms,
    Object.assign({}, ...rooms.map((r) => r.lineNames)),
  );
  for (const r of homeRooms) r.cameras = cameras.filter((c) => c.roomId === r.id);

  // Floors, ground up. Rooms without a floor come last, under no heading.
  const floorList = [...(registry?.floors ?? [])].sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const floors: HomeFloor[] = floorList.map((f) => ({
    id: f.floor_id, name: f.name, climate: [], rooms: homeRooms.filter((r) => r.floorId === f.floor_id),
  }));
  const known = new Set(floorList.map((f) => f.floor_id));
  floors.push({ id: null, name: null, climate: [], rooms: homeRooms.filter((r) => !r.floorId || !known.has(r.floorId)) });

  yield;
  // Things nobody put in a room yet. They still have to be somewhere. A group is left out when
  // its members show by themselves: "All Lights" is the lights already in the rooms.
  const shownIds = new Set(homeRooms.flatMap((r) => r.lines.flatMap((l) => l.ids)));
  const alone = new Set([...[...shownIds].flatMap((id) => leavesOf(id, states)), ...loose.filter((e) => !membersOf(e).length).map((e) => e.entity_id)]);
  const astray = loose.filter((e) => (isCar(e.entity_id) || !['climate', 'lock', 'alarm_control_panel', 'input_boolean'].includes(domainOf(e.entity_id)))
    && !shownIds.has(e.entity_id) && !e.attributes.is_hue_group && (!e.attributes.entity_id || !leavesOf(e.entity_id, states).some((id) => alone.has(id))));
  const other = roomLines(astray, '', states, deviceOf).map((l) => (l.kind === 'lock' ? { ...l, quiet: true } : l));
  if (other.length) {
    const own = rooms.find((r) => r.id === OTHER);
    floors[floors.length - 1].rooms.push(arranged(own ?? {}, {
      id: OTHER, name: 'Not in a room', floorId: null, lines: other, temperatures: [], sensors: [],
      hidden: own?.hidden ?? false, hiddenLines: own?.hiddenLines ?? [],
      cameras: cameras.filter((c) => other.some((l) => l.key === c.id)),
      // In a home sorted into rooms these are firewall rules, car windows and old laptops.
      aside: homeRooms.filter((r) => r.lines.length).length > 1,
    }));
  }

  yield;
  // Air conditioning often serves a floor and has no room: "First Floor A/C".
  const house: Line[] = [];
  for (const e of loose.filter((x) => domainOf(x.entity_id) === 'climate' && !shownIds.has(x.entity_id)).sort(byName)) {
    const n = friendly(e).toLowerCase();
    const floor = floors.find((f) => f.name && n.startsWith(f.name.toLowerCase()));
    if (floor) floor.climate.push(single('climate', e, floor.name!, 'A/C'));
    else house.push(single('climate', e, '', 'Heating'));
  }
  for (const e of wholeHouse) {
    const after = friendly(e).replace(/^.*\b(house|whole home)\b\s*/i, '');
    house.push({ ...single('climate', e, '', 'Heating'), name: after || 'Heating' });
  }
  const alarms = primary.filter((e) => domainOf(e.entity_id) === 'alarm_control_panel').map((e) => e.entity_id);
  for (const e of loose.filter((x) => domainOf(x.entity_id) === 'lock' && !isCar(x.entity_id) && !shownIds.has(x.entity_id)).sort(byName)) house.push(lockLine(e, ''));
  house.unshift(...alarms.map((id) => single('alarm', states[id], '', 'Alarm')));
  const energy = energyLine(primary);
  if (energy) house.push(energy);
  house.push(...applianceLines(primary));

  const classed = (...dc: string[]) =>
    primary.filter((e) => domainOf(e.entity_id) === 'binary_sensor' && dc.includes(String(e.attributes.device_class))).map((e) => e.entity_id);
  const weathers = primary.filter((e) => domainOf(e.entity_id) === 'weather' && !/hourly/i.test(e.entity_id));
  const weather = weathers.find((e) => e.attributes.temperature != null) ?? weathers[0];

  yield;
  // Batteries in things that guard or watch the house. Phones and cars look after themselves.
  const fixed = new Set(primary
    .filter((e) => ['lock', 'cover', 'camera', 'climate', 'valve'].includes(domainOf(e.entity_id))
      || (domainOf(e.entity_id) === 'binary_sensor' && GUARDS.has(String(e.attributes.device_class))))
    .map((e) => deviceOf(e.entity_id)));
  const batteries = Object.values(states).filter((e) => {
    const d = e.attributes.device_class === 'battery' && domainOf(e.entity_id) === 'sensor' && e.attributes.unit_of_measurement === '%'
      ? deviceOf(e.entity_id) : null;
    return d && fixed.has(d) && !roaming.has(d);
  }).map((e) => e.entity_id);

  return {
    floors: floors.filter((f) => f.rooms.length),
    house,
    cameras,
    weather: weather?.entity_id ?? null,
    watch: { smoke: classed('smoke', 'carbon_monoxide', 'gas'), water: classed('moisture'), alarms, batteries },
  };
}
