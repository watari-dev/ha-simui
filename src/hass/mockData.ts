import type { RawRegistry } from '../dashboard/areas';
import { SCENES } from './sampleCameras';
import { COVERS } from './sampleCovers';
import { samplePast, wattsAt } from './samplePast';
import { SAMPLE_AREAS, sampleRooms } from './sampleRooms';
import type { CallService, HassEntities, HassEntity, HassSource } from '../types';

// Faithful local snapshot: real entity IDs/states from the connected HA demo
// instance, with demo-accurate attributes and room-hinting names so the
// per-room generator produces a believable multi-room dashboard. callService
// mutates state optimistically (preserving per-entity identity) so the UI is
// genuinely interactive — and the per-entity subscriptions stay surgical.
const T = new Date(Date.now() - 5 * 3_600_000).toISOString();
/** Power right now, from the same made-up day the graphs draw. */
const W = wattsAt(Date.now());
const w = (n: number) => String(Math.round(n));

function ent(entity_id: string, state: string, attributes: Record<string, unknown>): HassEntity {
  return {
    entity_id,
    state,
    attributes,
    last_changed: T,
    last_updated: T,
    context: { id: 'mock', parent_id: null, user_id: null },
  } as HassEntity;
}

const ENTITIES: HassEntity[] = [
  // Living Room
  ent('climate.hvac', 'cool', { friendly_name: 'Living Room Thermostat', current_temperature: 23, temperature: 21, supported_features: 385, hvac_modes: ['off', 'heat', 'cool'], min_temp: 7, max_temp: 35, target_temp_step: 0.5, hvac_action: 'cooling' }),
  ent('light.ceiling_lights', 'on', { friendly_name: 'Living Room Ceiling', brightness: 204, color_mode: 'color_temp', color_temp_kelvin: 2700, supported_color_modes: ['color_temp'] }),
  ent('media_player.living_room', 'playing', { friendly_name: 'Living Room', entity_picture: COVERS.night, media_title: 'Midnight City', media_artist: 'M83', media_duration: 244, media_position: 92, volume_level: 0.45, supported_features: 64445 }),
  ent('cover.living_room_window', 'open', { friendly_name: 'Living Room Blinds', device_class: 'blind', current_position: 60, supported_features: 15 }),
  ent('fan.living_room_fan', 'off', { friendly_name: 'Living Room Fan', percentage: 0, supported_features: 49 }),
  // The clutter of a real room: bulbs, two groups of the same bulbs, and a status LED.
  ...[1, 2, 3, 4].map((n) => ent(`light.living_room_downlight_${n}`, 'on', { friendly_name: `Living Room Downlight ${n}`, brightness: 180, color_mode: 'color_temp', color_temp_kelvin: 3000, supported_color_modes: ['color_temp'] })),
  ent('light.living_room_downlights', 'on', { friendly_name: 'Living Room Downlights', brightness: 180, color_mode: 'color_temp', color_temp_kelvin: 3000, supported_color_modes: ['color_temp'], entity_id: [1, 2, 3, 4].map((n) => `light.living_room_downlight_${n}`) }),
  ent('light.living_room_hue_group', 'on', { friendly_name: 'Living Room Hue group', brightness: 180, color_mode: 'color_temp', supported_color_modes: ['color_temp'], entity_id: [1, 2, 3, 4].map((n) => `light.living_room_downlight_${n}`) }),
  ent('light.living_room_hub_led', 'on', { friendly_name: 'Living Room Hub LED' }),

  // Kitchen
  ent('light.kitchen_lights', 'on', { friendly_name: 'Kitchen Lights', brightness: 180, rgb_color: [255, 200, 120], color_mode: 'rgb' }),
  ent('media_player.kitchen', 'playing', { friendly_name: 'Kitchen', entity_picture: COVERS.red, media_title: 'Redbone', media_artist: 'Childish Gambino', media_duration: 327, media_position: 210, volume_level: 0.3, supported_features: 64445 }),
  ent('cover.kitchen_window', 'closed', { friendly_name: 'Kitchen Blinds', device_class: 'blind', current_position: 0, supported_features: 15 }),
  ent('lock.kitchen_door', 'unlocked', { friendly_name: 'Kitchen Door' }),
  ent('binary_sensor.kitchen_window', 'off', { friendly_name: 'Kitchen Window', device_class: 'window' }),
  ent('binary_sensor.pantry_door', 'off', { friendly_name: 'Pantry Door', device_class: 'door' }),
  ent('sensor.kitchen_temperature', '24.3', { friendly_name: 'Kitchen Temperature', unit_of_measurement: '°C', device_class: 'temperature' }),

  // Bedroom
  ent('light.bed_light', 'off', { friendly_name: 'Bed Light', supported_color_modes: ['color_temp'] }),
  ent('light.bedside_lamp_left', 'off', { friendly_name: 'Bedside Lamp Left', supported_color_modes: ['brightness'] }),
  ent('light.bedside_lamp_right', 'off', { friendly_name: 'Bedside Lamp Right', supported_color_modes: ['brightness'] }),
  ent('binary_sensor.bedroom_window', 'on', { friendly_name: 'Bedroom Window', device_class: 'window' }),
  ent('sensor.bedroom_temperature', '20.6', { friendly_name: 'Bedroom Temperature', unit_of_measurement: '°C', device_class: 'temperature' }),
  ent('media_player.bedroom', 'paused', { friendly_name: 'Bedroom', supported_features: 64445 }),

  // Office
  ent('light.office_rgbw_lights', 'on', { friendly_name: 'Office RGBW Lights', brightness: 150, rgb_color: [180, 120, 255], hs_color: [267, 53], color_mode: 'hs', supported_color_modes: ['hs', 'color_temp'] }),
  ent('sensor.office_temperature', '22.4', { friendly_name: 'Office Temperature', unit_of_measurement: '°C', device_class: 'temperature' }),

  // Hallway / Garage
  ent('cover.hall_window', 'open', { friendly_name: 'Hallway Blinds', device_class: 'blind', current_position: 70, supported_features: 15 }),
  ent('cover.garage_door', 'closed', { friendly_name: 'Garage Door', device_class: 'garage', supported_features: 11 }),
  ent('light.garage_strip', 'unavailable', { friendly_name: 'Garage Strip' }),

  // Outdoor
  ent('sensor.outside_temperature', '15.6', { friendly_name: 'Outside Temperature', unit_of_measurement: '°C', device_class: 'temperature' }),
  ent('sensor.outside_humidity', '54', { friendly_name: 'Outside Humidity', unit_of_measurement: '%', device_class: 'humidity' }),

  // Cameras. The doorbell and the driveway notice movement; the side path has been offline for a while.
  ent('camera.front_doorbell', 'idle', { friendly_name: 'Front Doorbell', entity_picture: SCENES.dusk }),
  ent('event.front_doorbell_ring', '2026-06-14T01:12:00+00:00', { friendly_name: 'Front Doorbell Ring', device_class: 'doorbell' }),
  ent('binary_sensor.front_doorbell_motion', 'off', { friendly_name: 'Front Doorbell Motion', device_class: 'motion' }),
  ent('camera.garden', 'idle', { friendly_name: 'Garden Camera', entity_picture: SCENES.day }),
  ent('camera.driveway', 'recording', { friendly_name: 'Driveway Camera', entity_picture: SCENES.night }),
  ent('binary_sensor.driveway_motion', 'on', { friendly_name: 'Driveway Motion', device_class: 'motion' }),
  ent('camera.side_path', 'unavailable', { friendly_name: 'Side Path Camera' }),

  // Whole-home (no room hint)
  ent('climate.ecobee', 'cool', { friendly_name: 'Ecobee', current_temperature: 23, temperature: 21, target_temp_step: 0.5, min_temp: 7, max_temp: 35, supported_features: 385, hvac_modes: ['off', 'heat', 'cool'], hvac_action: 'cooling' }),
  ent('lock.front_door', 'locked', { friendly_name: 'Front Door' }),
  ent('climate.upstairs_ac', 'off', { friendly_name: 'Upstairs A/C', current_temperature: 22.5, supported_features: 384, hvac_modes: ['off', 'cool', 'fan_only'] }),
  ent('alarm_control_panel.home', 'disarmed', { friendly_name: 'Alarm', supported_features: 7 }),
  ent('weather.home', 'partlycloudy', { friendly_name: 'Home', temperature: 14, temperature_unit: '°C' }),
  ent('sensor.dryer_time_remaining', '35', { friendly_name: 'Dryer time remaining', unit_of_measurement: 'min' }),
  ent('lock.openable_lock', 'locked', { friendly_name: 'Side Gate' }),
  ent('switch.decorative_lights', 'on', { friendly_name: 'Decorative Lights' }),
  ent('switch.ac', 'off', { friendly_name: 'AC' }),
  ent('sensor.energy_consumption', '4.2', { friendly_name: 'Total Energy', unit_of_measurement: 'kWh', device_class: 'energy' }),

  // Power: panels, a battery and the grid, by the time of day, and a few circuits.
  // Tesla sign idiom: +grid = import, -grid = export; +battery = discharge, - = charge.
  ent('sensor.solar_power', w(W.solar), { friendly_name: 'Solar Power', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.home_power', w(W.home), { friendly_name: 'Home Power', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.grid_power', w(W.grid), { friendly_name: 'Grid Power', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.battery_power', w(W.battery), { friendly_name: 'Battery Power', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.battery_charge', w(W.soc), { friendly_name: 'Battery Charge', unit_of_measurement: '%', device_class: 'battery' }),
  ent('sensor.kitchen_power', '420', { friendly_name: 'Kitchen Circuit', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.garage_power', '180', { friendly_name: 'Garage Circuit', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.office_power', '95', { friendly_name: 'Office Circuit', unit_of_measurement: 'W', device_class: 'power' }),
  ent('sensor.laundry_power', '12', { friendly_name: 'Laundry Circuit', unit_of_measurement: 'W', device_class: 'power' }),
  ...sampleRooms(ent),
];

/** Where things are. The sample home has a few floors, like many real ones. */
const AREAS: [id: string, name: string, floor: string | null, entities: string[]][] = [
  ['living_room', 'Living Room', 'ground', ['climate.hvac', 'light.ceiling_lights', 'media_player.living_room', 'cover.living_room_window', 'fan.living_room_fan', 'light.living_room_downlights', 'light.living_room_hue_group', 'light.living_room_hub_led', ...[1, 2, 3, 4].map((n) => `light.living_room_downlight_${n}`)]],
  ['kitchen', 'Kitchen', 'ground', ['light.kitchen_lights', 'media_player.kitchen', 'cover.kitchen_window', 'lock.kitchen_door', 'binary_sensor.kitchen_window', 'binary_sensor.pantry_door', 'sensor.kitchen_temperature', 'sensor.kitchen_power']],
  ['hallway', 'Hallway', 'ground', ['cover.hall_window', 'lock.front_door', 'camera.front_doorbell']],
  ['garage', 'Garage', 'ground', ['cover.garage_door', 'light.garage_strip', 'sensor.garage_power', 'camera.driveway']],
  ['bedroom', 'Bedroom', 'upstairs', ['light.bed_light', 'light.bedside_lamp_left', 'light.bedside_lamp_right', 'media_player.bedroom', 'binary_sensor.bedroom_window', 'sensor.bedroom_temperature']],
  ['office', 'Office', 'upstairs', ['light.office_rgbw_lights', 'sensor.office_temperature', 'sensor.office_power']],
  ['garden', 'Garden', null, ['switch.decorative_lights', 'lock.openable_lock', 'camera.garden', 'camera.side_path', 'sensor.outside_temperature', 'sensor.outside_humidity']],
  ...SAMPLE_AREAS,
];

/** Sensors that are part of a camera. */
const DEVICES: Record<string, string> = {
  'camera.front_doorbell': 'doorbell', 'event.front_doorbell_ring': 'doorbell', 'binary_sensor.front_doorbell_motion': 'doorbell',
  'camera.driveway': 'driveway', 'binary_sensor.driveway_motion': 'driveway',
};

const REGISTRY: RawRegistry = {
  areas: AREAS.map(([area_id, name, floor_id]) => ({ area_id, name, floor_id })),
  floors: [{ floor_id: 'ground', name: 'Ground floor', level: 0 }, { floor_id: 'upstairs', name: 'Upstairs', level: 1 }, { floor_id: 'attic', name: 'Attic', level: 2 }],
  devices: [...new Set(Object.values(DEVICES))].map((id) => ({ id, area_id: null })),
  entities: ENTITIES.map((e) => ({
    entity_id: e.entity_id, device_id: DEVICES[e.entity_id] ?? null, area_id: AREAS.find((a) => a[3].includes(e.entity_id))?.[0] ?? null,
  })),
};

const SNAPSHOT: HassEntities = Object.fromEntries(ENTITIES.map((e) => [e.entity_id, e]));

function apply(states: HassEntities, domain: string, service: string, data: Record<string, unknown> | undefined, id: string): void {
  const e = states[id];
  if (!e) return;
  const attrs = { ...e.attributes };
  let state = e.state;

  if (service === 'toggle') state = e.state === 'on' ? 'off' : 'on';
  else if (service === 'turn_on') state = 'on';
  else if (service === 'turn_off') state = 'off';

  if (domain === 'climate' && service === 'turn_on') state = 'cool';
  if (domain === 'fan' && service === 'set_percentage' && data) {
    attrs.percentage = Number(data.percentage);
    state = attrs.percentage ? 'on' : 'off';
  }
  if (domain === 'light' && Array.isArray(data?.hs_color)) { attrs.hs_color = data.hs_color; attrs.rgb_color = undefined; }
  if (domain === 'light' && service === 'turn_on' && attrs.brightness == null) attrs.brightness = 153;
  if (domain === 'light' && service === 'turn_on' && data && data.brightness_pct != null) {
    attrs.brightness = Math.round((Number(data.brightness_pct) / 100) * 255);
  }
  if (domain === 'lock') {
    if (service === 'lock') state = 'locked';
    if (service === 'unlock') state = 'unlocked';
  }
  if (domain === 'cover') {
    if (service === 'open_cover') { state = 'open'; if ('current_position' in attrs) attrs.current_position = 100; }
    if (service === 'close_cover') { state = 'closed'; if ('current_position' in attrs) attrs.current_position = 0; }
    if (service === 'set_cover_position' && data && data.position != null) {
      const p = Number(data.position);
      attrs.current_position = p;
      state = p > 0 ? 'open' : 'closed';
    }
  }
  if (domain === 'media_player') {
    if (service === 'media_play_pause') state = e.state === 'playing' ? 'paused' : 'playing';
    if (service === 'volume_set' && data && data.volume_level != null) attrs.volume_level = Number(data.volume_level);
  }
  if (domain === 'climate' && service === 'set_temperature' && data && data.temperature != null) {
    attrs.temperature = Number(data.temperature);
  }

  states[id] = { ...e, state, attributes: attrs };
}

/** The sample home, or a snapshot of a real one (`VITE_SAMPLE_URL`, local only). */
export function createMockSource(from?: { states: HassEntities; registry: RawRegistry }): HassSource {
  let states: HassEntities = { ...(from?.states ?? SNAPSHOT) };
  const listeners = new Set<() => void>();

  // The answer comes a moment later, as it does from Home Assistant.
  const callService: CallService = async (domain, service, data, target) => {
    await new Promise((done) => setTimeout(done, 40));
    const raw = target?.entity_id;
    const ids = raw ? (Array.isArray(raw) ? raw : [raw]) : [];
    // A command to a group reaches its members, as it does in Home Assistant.
    const reach = (id: string): string[] => [id, ...((states[id]?.attributes.entity_id as string[] | undefined) ?? []).flatMap(reach)];
    ids.flatMap(reach).forEach((id) => apply(states, domain, service, data, id));
    // And a group shows what its members do.
    for (const e of Object.values(states)) {
      const of = e.attributes.entity_id;
      if (domain !== 'light' || !Array.isArray(of) || !e.entity_id.startsWith('light.')) continue;
      const state = of.some((id) => states[id]?.state === 'on') ? 'on' : 'off';
      if (state !== e.state && e.state !== 'unavailable') states[e.entity_id] = { ...e, state };
    }
    states = { ...states }; // new map; unchanged entities keep identity
    listeners.forEach((l) => l());
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getStates: () => states,
    callService,
    registry: from?.registry ?? REGISTRY,
    past: (id, start, end) => samplePast(states, id, start, end),
  };
}
