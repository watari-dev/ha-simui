import type { HassEntity } from '../types';

type Ent = (id: string, state: string, attributes: Record<string, unknown>) => HassEntity;

/** The rest of the sample home: enough rooms, people and scenes to need a list. All of it made up. */
export const sampleRooms = (ent: Ent): HassEntity[] => {
  const lamp = (id: string, name: string, brightness?: number, more: Record<string, unknown> = {}) =>
    ent(`light.${id}`, brightness ? 'on' : 'off', { friendly_name: name, brightness, color_mode: 'color_temp', color_temp_kelvin: 2700, supported_color_modes: ['color_temp'], ...more });
  const warmth = (id: string, name: string, v: number) =>
    ent(`sensor.${id}_temperature`, String(v), { friendly_name: `${name} Temperature`, unit_of_measurement: '°C', device_class: 'temperature' });
  return [
    lamp('dining_pendant', 'Dining Pendant', 153), warmth('dining', 'Dining Room', 22.1),
    lamp('laundry_light', 'Laundry Light'), warmth('laundry', 'Laundry', 21.6),
    ent('switch.washing_machine', 'on', { friendly_name: 'Washing Machine', device_class: 'outlet' }),
    lamp('kids_night_light', 'Night Light', 31, { color_temp_kelvin: 2000 }), lamp('kids_ceiling', 'Kids Room Ceiling'), warmth('kids_room', 'Kids Room', 21.2),
    ent('cover.kids_blackout', 'closed', { friendly_name: 'Kids Room Blackout', device_class: 'blind', current_position: 0, supported_features: 15 }),
    lamp('bathroom_mirror', 'Mirror Light'), lamp('bathroom_ceiling', 'Bathroom Ceiling'), warmth('bathroom', 'Bathroom', 22.8),
    ent('fan.bathroom_extractor', 'off', { friendly_name: 'Extractor Fan' }),
    lamp('attic_light', 'Attic Light'), warmth('attic', 'Attic', 24.4),
    ent('person.alex', 'home', { friendly_name: 'Alex' }),
    ent('person.robin', 'home', { friendly_name: 'Robin' }),
    ...[['good_night', 'Good Night'], ['movie', 'Movie'], ['dinner', 'Dinner'], ['leaving', 'Leaving'], ['sunday', 'Sunday']]
      .map(([id, name]) => ent(`scene.${id}`, 'unknown', { friendly_name: name })),
  ];
};

export const SAMPLE_AREAS: [id: string, name: string, floor: string | null, entities: string[]][] = [
  ['dining', 'Dining Room', 'ground', ['light.dining_pendant', 'sensor.dining_temperature']],
  ['laundry', 'Laundry', 'ground', ['light.laundry_light', 'sensor.laundry_temperature', 'switch.washing_machine', 'sensor.laundry_power']],
  ['kids_room', 'Kids Room', 'upstairs', ['light.kids_night_light', 'light.kids_ceiling', 'sensor.kids_room_temperature', 'cover.kids_blackout']],
  ['bathroom', 'Bathroom', 'upstairs', ['light.bathroom_mirror', 'light.bathroom_ceiling', 'sensor.bathroom_temperature', 'fan.bathroom_extractor']],
  ['attic', 'Attic', 'attic', ['light.attic_light', 'sensor.attic_temperature']],
];
