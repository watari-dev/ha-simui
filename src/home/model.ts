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
import { byText, domainOf, friendly, noteStart } from '../util';
import { camerasOf, type CameraInfo } from '../camera/list';
import { atOnce } from '../inSteps';
import { arranged } from './arranged';
import { zoneName } from './ac';
import { curate, leavesOf } from './curate';
import { isBeep } from './hazard';
import { guesses, kinOf, NO_KIN, type Kin } from './kin';
import { isStatusLight, lineName, stem, whichOne, withoutRoom } from './names';
import { DEVICE_TEMP, ofRoom, readingsOf } from './readings';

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
  /** A fan that also heats: its thermostat. */
  heater?: string;
  /** An air conditioner with vents of its own: their thermostats. */
  zones?: string[];
  /** One such vent: the air conditioner it belongs to. */
  ac?: string;
  /** Who made it: for the find box. */
  maker?: string;
  /** A lock with a sensor on its door. */
  door?: string[];
  /** A blind whose motor never says where it is. */
  blindly?: boolean;
}

/** Every entity a line speaks for. `ids` are the ones a plain command goes to. */
export const watched = (l: Line): string[] => (l.heater || l.zones || l.ac || l.door ? [...l.ids, ...(l.zones ?? []), ...(l.door ?? []), ...[l.heater, l.ac].filter((x) => x !== undefined)] : l.ids);

export interface HomeRoom {
  id: string; // the dashboard config's room id
  name: string;
  floorId: string | null;
  lines: Line[];
  /** Candidate room temperatures, best first. */
  temperatures: string[];
  /** For the room page: the best reading of each kind, and the ones that say the same again. */
  sensors: string[];
  /** What each of `sensors` measures, for the find box. */
  measures?: string[];
  spare?: string[];
  hidden: boolean;
  hiddenLines: string[];
  cameras: CameraInfo[];
  /** The vent of the home's air conditioner that serves this room. Shown on the room's own page. */
  vent?: Line;
  /** Devices without a room, in a home that uses rooms: one quiet link, not a card. */
  aside?: boolean;
}

export interface HomeFloor {
  id: string | null;
  name: string | null;
  /** Units that serve the floor and nothing else. Vents of one big unit are part of that unit. */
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
  /** `heard`: cameras that listen for the beep of a smoke alarm. They are no smoke sensors. */
  watch: { smoke: string[]; heard: string[]; water: string[]; alarms: string[]; batteries: string[]; people: string[] };
  /** Scenes, scripts and helpers. On no page about devices, but the find box knows them. */
  tools: { line: Line; note: string }[];
}

/** Which kinds each tab shows. `rooms` shows everything the room cap allows. */
export const TABS: Record<string, LineKind[]> = {
  lights: ['light'],
  climate: ['climate', 'air', 'fan'],
  blinds: ['cover'],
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
  entities: HassEntity[], room: string, states: HassEntities, deviceOf: (id: string) => string | null = () => null, kin: Kin = NO_KIN,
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
    const l = single('garage', e, room, 'Door');
    const name = l.name === 'Door' && /garage/i.test(`${e.attributes.device_class} ${friendly(e)}`) ? 'Garage Door' : l.name;
    lines.push({ ...l, name, ...(mixed && { quiet: true }) });
  }
  const blinds = covers.filter((e) => !garage.includes(e));
  const word = blinds.every((e) => /window|awning/.test(String(e.attributes.device_class ?? ''))) ? 'Window' : 'Blinds';
  lines.push(...curate(blinds, states, room, word).map((c) => ({ ...c, kind: 'cover' as const, ...(c.ids.every((id) => guesses(id, states, kin)) && { blindly: true }) })));

  // The heater of a fan that is here too is on the fan's line.
  const fans = new Set(of('fan').map((e) => e.entity_id));
  for (const e of of('climate')) if (!fans.has(kin.fanOf.get(e.entity_id) ?? '')) lines.push(single('climate', e, room, 'Heating'));
  for (const e of of('lock')) lines.push(lockLine(e, room));
  for (const e of of('fan')) { const heater = kin.heaterOf.get(e.entity_id); lines.push({ ...single('fan', e, room, 'Fan'), ...(heater && { heater }) }); }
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
  // The sensor on a door with a lock is that door: one line, which knows both.
  for (const l of contacts.values()) {
    const lock = lines.find((x) => x.kind === 'lock' && x.name === l.name);
    if (lock) lock.door = l.ids; else lines.push(l);
  }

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

function temperatureCandidates(entities: HassEntity[], room: string, chosen?: string | null): string[] {
  const temps = entities.filter(
    (e) => domainOf(e.entity_id) === 'sensor' && e.attributes.device_class === 'temperature' && !DEVICE_TEMP.test(e.entity_id),
  );
  temps.sort((a, b) => ofRoom(a, room) - ofRoom(b, room));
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

const GUARDS = new Set(['door', 'window', 'garage_door', 'opening', 'motion', 'occupancy', 'presence', 'smoke', 'carbon_monoxide', 'gas', 'moisture', 'vibration']);

/** Rooms a floor's vent is not for, or that nobody cools for their own sake. */
const UNCOOLED = /\b(outdoors?|outside|garden|yard|backyard|balcony|patio|terrace|deck|porch|driveway|laneway|pool|garage|shed|attic|loft|cellar|basement|server|cupboard|closet|storage|laundry|bath(room)?|ensuite|toilet|wc|powder|entry|hall(way)?|landing|stairs?)\b/i;

const TOOLS: Record<string, string> = {
  scene: 'Scene', script: 'Script', input_button: 'Button', input_select: 'Setting', input_boolean: 'Setting', input_number: 'Setting', timer: 'Timer',
};

/** The room for devices that Home Assistant has in no area. */
export const OTHER = 'other';

export const buildHome = (rooms: Room[], ctx: Ctx): HomeModel => atOnce(homeSteps(rooms, ctx));

/** The same, with places to pause: a big home is a lot to look through while the panel starts. */
export function* homeSteps(rooms: Room[], ctx: Ctx): Generator<void, HomeModel> {
  const { states, registry } = ctx;
  noteStart(Object.values(states).map((e) => e.last_changed));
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

  const makers = new Map(registry?.devices.map((d) => [d.id, d.manufacturer ?? '']));
  const madeBy = (l: Line): Line => { const maker = makers.get(deviceOf(l.ids[0]) ?? ''); if (maker) l.maker = maker; return l; };
  const looseIds = new Set(loose.map((e) => e.entity_id));
  const deviceOf = (id: string) => meta.get(id)?.device_id ?? null;
  // A car locks and has windows too, and they are not the house's. Only what moves by satellite is a car:
  // a router's tracker can sit on the same device as a door lock with Wi-Fi.
  const roaming = new Set(Object.keys(states).filter((id) => id.startsWith('device_tracker.') && states[id].attributes.source_type === 'gps').map(deviceOf));
  const isCar = (id: string) => /^(lock|cover|binary_sensor)\./.test(id) && !!deviceOf(id) && roaming.has(deviceOf(id));
  const wholeHouse: HassEntity[] = [];
  const kin = kinOf(registry, states);
  /** A big unit, or one of its vents: on one line for the whole home. */
  const ducted = (e: HassEntity) => kin.zonesOf.has(e.entity_id) || kin.acOf.has(e.entity_id);
  const areas = new Map(registry?.areas.map((a) => [a.area_id, a]));
  yield;
  const homeRooms: HomeRoom[] = [];
  const areaOf = new Map<string, string>();
  for (const r of rooms) {
    if (r.id === OTHER) continue;
    const area = r.areaId ? areas.get(r.areaId) : [...areas.values()].find((a) => a.name === r.name);
    const name = area?.name ?? r.name;
    if (area) areaOf.set(r.id, area.area_id);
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
    const house = (e: HassEntity) => domainOf(e.entity_id) === 'climate' && (ducted(e) || /\b(house|whole home)\b/i.test(friendly(e)));
    if (entities.some(house)) {
      wholeHouse.push(...entities.filter(house));
      entities = entities.filter((e) => !house(e));
    }
    homeRooms.push(arranged(r, {
      id: r.id,
      name,
      floorId: area?.floor_id ?? null,
      lines: roomLines(entities, name, states, deviceOf, kin).map((l) => (l.ids.every(isCar) ? { ...l, quiet: true } : l)).map(madeBy),
      temperatures: temperatureCandidates(entities, name, area?.temperature_entity_id),
      ...readingsOf(entities, name, [area?.temperature_entity_id, area?.humidity_entity_id]),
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
  // A second integration's copy of a speaker that is in a room already.
  const plain = (id: string) => friendly(states[id] ?? { entity_id: id, attributes: {} } as HassEntity).replace(/(\s*\((\d+|ma|roon|airplay|cast)\))+$/i, '').toLowerCase();
  const playing = new Set(homeRooms.flatMap((r) => r.lines.filter((l) => l.kind === 'media').flatMap((l) => l.ids.map(plain))));
  const other = roomLines(astray, '', states, deviceOf, kin)
    .filter((l) => l.kind !== 'media' || !l.ids.some((id) => playing.has(plain(id))))
    .filter((l) => !/^(cover|contact)$/.test(l.kind) || !l.ids.every(isCar)) // a car's windows and boot are for the car's own app
    .map((l) => (l.kind === 'lock' ? { ...l, quiet: true } : l));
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
  for (const e of loose.filter((x) => domainOf(x.entity_id) === 'climate' && !shownIds.has(x.entity_id) && !kin.fanOf.has(x.entity_id)).sort(byName)) {
    if (ducted(e)) { wholeHouse.push(e); continue; }
    const n = friendly(e).toLowerCase();
    const floor = floors.find((f) => f.name && n.startsWith(f.name.toLowerCase()));
    if (floor) floor.climate.push(single('climate', e, floor.name!, 'A/C'));
    else house.push(single('climate', e, '', 'Heating'));
  }
  const placeOf = (e: HassEntity) => { const m = meta.get(e.entity_id); return m?.area_id ?? device.get(m?.device_id ?? '') ?? null; };
  const units = wholeHouse.filter((e) => kin.zonesOf.has(e.entity_id));
  for (const e of units) {
    const zones = kin.zonesOf.get(e.entity_id)!.map((id) => states[id]);
    const cool = /a\/?c\b|air|cool/i.test(friendly(e)) || ((e.attributes.hvac_modes as string[] | undefined) ?? []).includes('cool');
    house.push({ ...single('climate', e, '', 'A/C'), name: units.length > 1 ? friendly(e) : cool ? 'A/C' : 'Heating', zones: zones.map((z) => z.entity_id) });
    // Which rooms each vent serves: its own area, or the room or the floor it is named after.
    for (const z of zones) {
      const [at, name] = [placeOf(z), zoneName(z, z.entity_id).toLowerCase()];
      const own = homeRooms.filter((r) => (at ? areaOf.get(r.id) === at : r.name.toLowerCase() === name));
      const floor = own.length ? undefined : floors.find((f) => f.name?.toLowerCase() === name);
      for (const r of own.length ? own : floor?.rooms.filter((x) => !UNCOOLED.test(x.name)) ?? []) {
        r.vent = { ...single('climate', z, '', 'A/C'), name: cool ? 'A/C' : 'Heating', ac: e.entity_id };
      }
    }
  }
  for (const e of wholeHouse.filter((x) => !ducted(x))) {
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
  const eyes = new Set(Object.keys(states).filter((id) => id.startsWith('camera.')).map(deviceOf).filter(Boolean));
  const heard = primary.filter((e) => domainOf(e.entity_id) === 'binary_sensor' && eyes.has(deviceOf(e.entity_id)) && isBeep(e)).map((e) => e.entity_id);
  const tools = primary.flatMap((e) => {
    const note = TOOLS[domainOf(e.entity_id)];
    return note && e.state !== 'unavailable' ? [{ note, line: { key: e.entity_id, kind: 'switch' as const, name: friendly(e), ids: [e.entity_id] } }] : [];
  });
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
    watch: { smoke: classed('smoke', 'carbon_monoxide', 'gas').filter((id) => !heard.includes(id)), heard, water: classed('moisture'), alarms, batteries, people: Object.keys(states).filter((id) => id.startsWith('person.')) },
    tools,
  };
}
