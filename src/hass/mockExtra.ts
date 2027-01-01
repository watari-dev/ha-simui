import type { CallService, HassEntities, HassEntity, HassSource } from '../types';
import { samplePast } from './samplePast';
import type { EntityRegistryEntry } from '../dashboard/areas';

// More devices for the sample home: one of every kind that has its own sheet, and the
// commands they answer. `withExtraDevices(createMockSource())` adds them.
//
// Code locks and alarms take 1234. "Shed Lock" refuses every command, to show a failure.

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function ent(entity_id: string, state: string, attributes: Record<string, unknown>, minutes = 130): HassEntity {
  return { entity_id, state, attributes, last_changed: ago(minutes), last_updated: ago(1), context: { id: 'mock', parent_id: null, user_id: null } } as HassEntity;
}

const EXTRA: HassEntity[] = [
  ent('light.office_strip', 'on', { friendly_name: 'Office Strip', brightness: 140, color_mode: 'hs', hs_color: [212, 70], supported_color_modes: ['hs'], effect_list: ['None', 'Rainbow', 'Slow fade', 'Candle', 'Sparkle'], effect: 'None', supported_features: 4 }),
  ent('light.porch_light', 'on', { friendly_name: 'Porch Light', color_mode: 'onoff', supported_color_modes: ['onoff'] }),
  ent('climate.landing', 'heat_cool', { friendly_name: 'Landing Thermostat', current_temperature: 21.5, current_humidity: 46, target_temp_low: 19, target_temp_high: 24, min_temp: 7, max_temp: 35, target_temp_step: 0.5, hvac_action: 'idle', hvac_modes: ['off', 'heat', 'cool', 'heat_cool', 'auto', 'dry', 'fan_only'], fan_modes: ['auto', 'low', 'medium', 'high', 'quiet'], fan_mode: 'auto', preset_modes: ['none', 'eco', 'away'], preset_mode: 'none', swing_modes: ['off', 'vertical'], swing_mode: 'off', supported_features: 2 | 8 | 16 | 32 | 128 | 256 }),
  // One air conditioner for the house, with a vent for each floor. The unit is set to a mode, the vents open and shut.
  ent('climate.house', 'cool', { friendly_name: 'Controller House A/C', current_temperature: 24, temperature: 22, min_temp: 15, max_temp: 30, target_temp_step: 0.5, hvac_modes: ['cool', 'heat', 'fan_only', 'dry', 'off'], fan_modes: ['low', 'medium', 'high', 'auto'], fan_mode: 'medium', supported_features: 1 | 8 | 128 | 256 }),
  ent('climate.upstairs', 'fan_only', { friendly_name: 'Upstairs A/C', current_temperature: 25.3, temperature: 22, min_temp: 15, max_temp: 30, hvac_modes: ['fan_only', 'heat_cool', 'off'], supported_features: 1 | 128 | 256 }),
  ent('climate.downstairs', 'off', { friendly_name: 'Downstairs A/C', current_temperature: 23.1, temperature: 22, min_temp: 15, max_temp: 30, hvac_modes: ['fan_only', 'heat_cool', 'off'], supported_features: 1 | 128 | 256 }),
  // A fan that also heats: two entities, one machine.
  ent('fan.office_heater', 'on', { friendly_name: 'Office Fan Heater', percentage: 50, percentage_step: 10, oscillating: false, preset_modes: ['Auto', 'Normal'], preset_mode: 'Normal', supported_features: 1 | 2 | 8 | 16 | 32 }),
  ent('climate.office_heater', 'fan_only', { friendly_name: 'Office Fan Heater', current_temperature: 21, temperature: 23, min_temp: 1, max_temp: 37, hvac_action: 'fan', hvac_modes: ['off', 'heat', 'fan_only'], supported_features: 1 }),
  ent('switch.office_heater_night_mode', 'off', { friendly_name: 'Office Fan Heater Night Mode' }),
  ent('climate.bathroom_heater', 'heat', { friendly_name: 'Bathroom Heater', current_temperature: 19.5, temperature: 22, min_temp: 5, max_temp: 30, target_temp_step: 0.5, hvac_action: 'heating', hvac_modes: ['off', 'heat'], supported_features: 1 }),
  ent('fan.bedroom_ceiling_fan', 'on', { friendly_name: 'Bedroom Ceiling Fan', percentage: 67, percentage_step: 100 / 3, direction: 'forward', oscillating: false, preset_modes: ['auto', 'sleep', 'breeze'], preset_mode: null, supported_features: 63 }),
  ent('cover.living_room_curtain', 'open', { friendly_name: 'Living Room Curtains', device_class: 'curtain', current_position: 80, supported_features: 15 }),
  ent('cover.office_venetian', 'open', { friendly_name: 'Office Venetian', device_class: 'blind', current_position: 35, current_tilt_position: 50, supported_features: 255 }),
  ent('cover.kitchen_skylight', 'closed', { friendly_name: 'Kitchen Skylight', device_class: 'window', supported_features: 3 }),
  ent('cover.driveway_gate', 'closed', { friendly_name: 'Driveway Gate', device_class: 'gate', current_position: 0, supported_features: 15 }),
  ent('valve.garden_tap', 'closed', { friendly_name: 'Garden Tap', device_class: 'water', supported_features: 3 }),
  ent('lock.back_door', 'locked', { friendly_name: 'Back Door', code_format: '^\\d{4}$', supported_features: 1, changed_by: 'Keypad' }),
  ent('lock.shed', 'locked', { friendly_name: 'Shed Lock' }),
  ent('lock.cellar', 'jammed', { friendly_name: 'Cellar Door' }, 4),
  ent('alarm_control_panel.shop', 'armed_away', { friendly_name: 'Shop Alarm', code_format: 'number', code_arm_required: false, supported_features: 63 }),
  ent('alarm_control_panel.studio', 'triggered', { friendly_name: 'Studio Alarm', code_format: 'text', code_arm_required: true, supported_features: 3 }, 2),
  ent('media_player.tv', 'on', { friendly_name: 'Living Room TV', device_class: 'tv', volume_level: 0.22, is_volume_muted: false, source: 'HDMI 1', source_list: ['HDMI 1', 'HDMI 2', 'Netflix', 'YouTube', 'Apple TV'], sound_mode_list: ['standard', 'cinema', 'night'], sound_mode: 'standard', supported_features: 4 | 8 | 128 | 256 | 2048 | 65536 }),
  ent('media_player.patio', 'playing', { friendly_name: 'Patio', media_title: 'The Rime of the Ancient Mariner (2015 Remaster)', media_artist: 'Iron Maiden', media_duration: 829, media_position: 311, media_position_updated_at: ago(0), volume_level: 0.35, shuffle: true, repeat: 'all', group_members: ['media_player.patio', 'media_player.den'], supported_features: 1 | 2 | 4 | 8 | 16 | 32 | 128 | 256 | 16384 | 32768 | 262144 | 524288 }),
  ent('media_player.den', 'idle', { friendly_name: 'Den', volume_level: 0.3, group_members: ['media_player.patio', 'media_player.den'], supported_features: 1 | 4 | 16384 | 524288 }),
  ent('media_player.loft', 'idle', { friendly_name: 'Loft', volume_level: 0.3, group_members: ['media_player.loft'], supported_features: 1 | 4 | 16384 | 524288 }),
  ent('vacuum.robot', 'docked', { friendly_name: 'Robot Vacuum', battery_level: 100, fan_speed: 'balanced', fan_speed_list: ['quiet', 'balanced', 'turbo', 'max'], supported_features: 8192 | 4 | 8 | 16 | 32 | 512 | 1024 }),
  ent('lawn_mower.robot', 'error', { friendly_name: 'Lawn Mower', supported_features: 7 }, 30),
  ent('humidifier.bedroom', 'on', { friendly_name: 'Bedroom Humidifier', humidity: 50, current_humidity: 43, min_humidity: 30, max_humidity: 80, action: 'humidifying', available_modes: ['auto', 'sleep', 'boost'], mode: 'auto', supported_features: 1 }),
  ent('water_heater.boiler', 'eco', { friendly_name: 'Boiler', current_temperature: 51, temperature: 55, min_temp: 40, max_temp: 65, operation_list: ['off', 'eco', 'heat_pump', 'performance'], operation_mode: 'eco', away_mode: 'off', supported_features: 15 }),
  ent('siren.hall', 'off', { friendly_name: 'Hall Siren', available_tones: ['burglar', 'fire', 'chime'], supported_features: 15 }),
  ent('binary_sensor.kitchen_smoke', 'off', { friendly_name: 'Kitchen Smoke Alarm', device_class: 'smoke' }),
  ent('binary_sensor.laundry_leak', 'on', { friendly_name: 'Laundry Leak', device_class: 'moisture' }, 6),
  ent('binary_sensor.patio_door', 'on', { friendly_name: 'Patio Door', device_class: 'door' }, 60 * 24 * 212),
  ent('binary_sensor.hall_motion', 'on', { friendly_name: 'Hall Motion', device_class: 'motion' }, 0),
  ent('sensor.printer_status', 'low_on_ink', { friendly_name: 'Printer' }),
  ent('sensor.next_bin_day', new Date(Date.now() + 3 * 86_400_000).toISOString(), { friendly_name: 'Next Bin Day', device_class: 'timestamp' }),
  ent('sensor.attic_temperature', 'unknown', { friendly_name: 'Attic Temperature', unit_of_measurement: '°C', device_class: 'temperature' }),
  ent('input_select.house_mode', 'Home', { friendly_name: 'House Mode', options: ['Home', 'Away', 'Guests', 'Sleep'] }),
  ent('select.washer_program', 'eco_40_60', { friendly_name: 'Washer Program', options: ['cotton', 'eco_40_60', 'synthetics', 'delicates', 'wool', 'quick_15', 'rinse_and_spin', 'drum_clean'] }),
  ent('input_number.wake_volume', '35', { friendly_name: 'Wake-up Volume', min: 0, max: 100, step: 5, mode: 'slider', unit_of_measurement: '%' }),
  ent('number.charge_limit', '16', { friendly_name: 'Car Charge Limit', min: 6, max: 32, step: 1, mode: 'box', unit_of_measurement: 'A' }),
  ent('input_text.note', 'Milk, eggs, bread', { friendly_name: 'Kitchen Note', min: 0, max: 100, mode: 'text' }),
  ent('input_text.wifi', 'sample-only', { friendly_name: 'Guest Wi-Fi Password', min: 0, max: 63, mode: 'password' }),
  ent('scene.movie_night', ago(60 * 26), { friendly_name: 'Movie Night' }),
  ent('script.good_night', 'off', { friendly_name: 'Good Night', last_triggered: ago(60 * 11) }),
  ent('button.doorbell_chime', 'unknown', { friendly_name: 'Test the Chime' }),
  ent('automation.hall_light', 'on', { friendly_name: 'Hall Light at Night', last_triggered: ago(60 * 9) }),
  ent('input_boolean.holiday', 'off', { friendly_name: 'Holiday Mode' }),
  ent('switch.old_heater', 'unavailable', { friendly_name: 'Old Heater Switch With a Really Long Name in the Workshop' }, 60 * 50),
  ent('person.sam', 'home', { friendly_name: 'Sam', latitude: 1, longitude: 1 }),
  ent('update.hub', 'on', { friendly_name: 'Hub Firmware', title: 'Hub Firmware', installed_version: '4.1.2', latest_version: '4.2.0', release_summary: 'Faster start, and a fix for lights that came back on.', release_url: 'https://www.home-assistant.io/', in_progress: false, supported_features: 1 }),
  ent('weather.forecast', 'rainy', {
    friendly_name: 'Forecast', temperature: 14.2, temperature_unit: '°C', humidity: 71, wind_speed: 18, wind_speed_unit: 'km/h', apparent_temperature: 12.6,
    forecast: ['rainy', 'partlycloudy', 'sunny', 'cloudy', 'lightning'].map((condition, i) => ({ datetime: new Date(Date.now() + i * 86_400_000).toISOString(), condition, temperature: 14 + i, templow: 8 + i })),
  }),
];

/** Which sample room each one is in. The rest belong to the whole home. */
const ROOMS: Record<string, string[]> = {
  living_room: ['cover.living_room_curtain', 'media_player.tv'],
  kitchen: ['cover.kitchen_skylight', 'binary_sensor.kitchen_smoke'],
  hallway: ['lock.back_door', 'siren.hall', 'binary_sensor.hall_motion'],
  bedroom: ['fan.bedroom_ceiling_fan', 'humidifier.bedroom'],
  office: ['light.office_strip', 'cover.office_venetian', 'fan.office_heater', 'climate.office_heater', 'switch.office_heater_night_mode'],
  garden: ['cover.driveway_gate', 'valve.garden_tap', 'lock.shed', 'lawn_mower.robot', 'light.porch_light', 'binary_sensor.patio_door'],
};

/** Which of them are one machine, and what that machine hangs on. */
const MACHINES: [device: string, entities: string[], via?: string][] = [
  ['house_ac', ['climate.house']],
  ['upstairs_vent', ['climate.upstairs'], 'house_ac'],
  ['downstairs_vent', ['climate.downstairs'], 'house_ac'],
  ['office_heater', ['fan.office_heater', 'climate.office_heater', 'switch.office_heater_night_mode']],
];

const STATE: Record<string, string> = {
  'lock.lock': 'locked', 'lock.unlock': 'unlocked', 'lock.open': 'open', 'alarm_control_panel.alarm_disarm': 'disarmed', 'alarm_control_panel.alarm_arm_home': 'armed_home',
  'alarm_control_panel.alarm_arm_away': 'armed_away', 'alarm_control_panel.alarm_arm_night': 'armed_night', 'alarm_control_panel.alarm_arm_vacation': 'armed_vacation',
  'alarm_control_panel.alarm_arm_custom_bypass': 'armed_custom_bypass', 'valve.open_valve': 'open', 'valve.close_valve': 'closed', 'vacuum.start': 'cleaning', 'vacuum.pause': 'paused',
  'vacuum.stop': 'idle', 'vacuum.return_to_base': 'returning', 'vacuum.clean_spot': 'cleaning', 'lawn_mower.start_mowing': 'mowing', 'lawn_mower.pause': 'paused', 'lawn_mower.dock': 'returning',
  'media_player.media_play': 'playing', 'media_player.media_pause': 'paused', 'media_player.media_stop': 'idle', 'media_player.turn_off': 'off', 'media_player.turn_on': 'idle',
};

/** What a command does to a device: the attributes it sets, and its new state. */
function answer(e: HassEntity, service: string, data: Record<string, unknown>): HassEntity {
  const a = { ...e.attributes };
  const [domain, name] = service.split('.');
  let state = STATE[service] ?? e.state;
  if (!STATE[service] && ['turn_on', 'turn_off'].includes(name)) state = name === 'turn_on' ? 'on' : 'off';
  if (domain === 'scene' || /button/.test(domain)) state = new Date().toISOString();
  if (domain === 'script') { state = 'off'; a.last_triggered = new Date().toISOString(); }
  if (domain === 'automation' && name === 'trigger') a.last_triggered = new Date().toISOString();
  if (name === 'select_option') state = String(data.option);
  if (name === 'set_value') state = String(data.value);
  if (domain === 'climate') {
    if (name === 'set_hvac_mode') {
      state = String(data.hvac_mode);
      a.hvac_action = state === 'off' ? 'off' : state === 'heat' ? 'heating' : state === 'cool' ? 'cooling' : 'idle';
    }
    if (name === 'turn_off') state = 'off';
    if (name === 'turn_on') state = ((a.hvac_modes as string[] | undefined) ?? ['heat']).find((m) => m !== 'off') ?? 'heat';
  }
  if (service === 'water_heater.set_operation_mode') state = String(data.operation_mode);
  if (service === 'water_heater.set_away_mode') { a.away_mode = data.away_mode ? 'on' : 'off'; return { ...e, attributes: a }; }
  if (/^set_(cover|valve)_position$/.test(name)) { a.current_position = data.position; state = Number(data.position) > 0 ? 'open' : 'closed'; }
  if (service === 'cover.open_cover' || service === 'cover.close_cover') { state = name === 'open_cover' ? 'open' : 'closed'; if (a.current_position != null) a.current_position = state === 'open' ? 100 : 0; }
  if (name === 'set_cover_tilt_position') a.current_tilt_position = data.tilt_position;
  if (domain === 'light' && name === 'turn_on') {
    if (data.brightness_pct != null) a.brightness = Math.round(Number(data.brightness_pct) * 2.55);
    else a.brightness ??= 153;
    if (data.hs_color) { a.hs_color = data.hs_color; a.rgb_color = undefined; a.color_mode = 'hs'; }
    if (data.color_temp_kelvin) { a.color_temp_kelvin = data.color_temp_kelvin; a.hs_color = undefined; a.color_mode = 'color_temp'; }
    if (data.effect) a.effect = data.effect;
  }
  if (domain === 'fan') {
    if (name === 'set_percentage') { a.percentage = data.percentage; state = Number(data.percentage) > 0 ? 'on' : 'off'; }
    if (name === 'turn_on' && !a.percentage) a.percentage = 100;
    if (name === 'set_preset_mode') a.preset_mode = data.preset_mode;
  }
  if (service === 'media_player.volume_mute') a.is_volume_muted = data.is_volume_muted;
  if (service === 'media_player.media_seek') { a.media_position = data.seek_position; a.media_position_updated_at = new Date().toISOString(); }
  // Most commands simply set an attribute of the same name.
  for (const k of ['temperature', 'target_temp_low', 'target_temp_high', 'humidity', 'fan_mode', 'preset_mode', 'swing_mode', 'fan_speed', 'mode', 'oscillating', 'direction', 'volume_level', 'source', 'sound_mode', 'shuffle', 'repeat']) {
    if (data[k] !== undefined) a[k] = data[k];
  }
  const now = new Date().toISOString();
  return { ...e, state, attributes: a, last_changed: state === e.state ? e.last_changed : now, last_updated: now };
}

const CODED = /^(lock\.(lock|unlock|open)|alarm_control_panel\.)/;

/** The sample home with these devices added. Their commands, and the ones the sample lacks, are answered here. */
export function withExtraDevices(base: HassSource): HassSource {
  const listeners = new Set<() => void>();
  /** Our devices, and base devices after a command answered here. */
  let own: HassEntities = Object.fromEntries(EXTRA.map((e) => [e.entity_id, e]));
  let seen: HassEntities | null = null;
  let merged: HassEntities = {};
  const getStates = () => {
    const now = base.getStates();
    if (seen !== now) { seen = now; merged = { ...now, ...own }; }
    return merged;
  };
  const tell = () => { seen = null; listeners.forEach((l) => l()); };

  const callService: CallService = async (domain, service, data = {}, target) => {
    const ids = [target?.entity_id ?? []].flat();
    const states = getStates();
    // A group's members, and everything the sample already answers, stay with the sample.
    if (!ids.every((id) => own[id]) && !/^(climate|media_player)$/.test(domain)) return base.callService(domain, service, data, target);
    await new Promise((r) => setTimeout(r, 120));
    if (ids.includes('lock.shed')) throw new Error('Failed to perform the action');
    for (const id of ids) {
      const e = states[id];
      if (!e) continue;
      const asks = CODED.test(`${domain}.${service}`) && e.attributes.code_format
        && !(service.startsWith('alarm_arm') && e.attributes.code_arm_required === false);
      if (asks && !data.code) throw new Error('This action requires a code but none was given');
      if (asks && data.code !== '1234') throw new Error('Invalid code provided');
      if (service === 'join' || service === 'unjoin') { own = group(states, own, id, service, data); continue; }
      own = { ...own, [id]: answer(e, `${domain}.${service}`, data) };
    }
    tell();
    return undefined;
  };

  const registry = base.registry && {
    ...base.registry,
    devices: [...base.registry.devices, ...MACHINES.map(([id, , via]) => ({ id, area_id: null, via_device_id: via ?? null }))],
    entities: [...base.registry.entities, ...EXTRA.map((e): EntityRegistryEntry & { platform: string } => ({
      entity_id: e.entity_id, device_id: MACHINES.find(([, ids]) => ids.includes(e.entity_id))?.[0] ?? null, platform: 'sample', area_id: Object.keys(ROOMS).find((r) => ROOMS[r].includes(e.entity_id)) ?? null,
    }))],
  };

  return {
    ...base,
    registry,
    past: (id, from, to) => samplePast(getStates(), id, from, to),
    getStates,
    callService,
    subscribe(listener) {
      listeners.add(listener);
      const off = base.subscribe(listener);
      return () => { listeners.delete(listener); off(); };
    },
  };
}

/** Speakers that play together share one list of members. */
function group(states: HassEntities, own: HassEntities, id: string, service: string, data: Record<string, unknown>): HassEntities {
  const members = (states[id].attributes.group_members as string[] | undefined) ?? [id];
  const next = service === 'join' ? [...new Set([...members, ...(data.group_members as string[])])] : members.filter((m) => m !== id);
  const set = (all: HassEntities, m: string, list: string[]): HassEntities =>
    states[m] ? { ...all, [m]: { ...states[m], attributes: { ...states[m].attributes, group_members: list } } } : all;
  let out = own;
  for (const m of next) out = set(out, m, next);
  return service === 'unjoin' ? set(out, id, [id]) : out;
}
