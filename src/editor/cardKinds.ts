// Every card in the gallery, in everyday words. `make` gives a finished card that draws at once.

import { energyRoles, powerUsers } from '../dashboard/presets/power';
import { OUTSIDE } from '../graphs/things';
import type { HassEntities } from '../types';
import { friendly, uid } from '../util';
import type { BlockConfig, BlockOptions, CardKind, ChartSpec, PreviewContext } from './types';

const card = (over: Partial<BlockConfig> & Pick<BlockConfig, 'type' | 'entityIds'>): BlockConfig => ({ id: uid(), span: 'full', ...over });

/** Numbers, dials, headings and lines are saved as a `card` that says what it is in `options`. */
const plain = (variant: NonNullable<BlockOptions['statVariant']>, span: BlockConfig['span'], entityIds: string[], more?: BlockOptions) =>
  card({ type: 'card', span, entityIds, options: { cardType: variant === 'label' ? 'section' : variant, statVariant: variant, ...more } });

const chart = (seed: string[], over: Partial<ChartSpec> = {}): BlockConfig =>
  card({
    type: 'chart',
    entityIds: seed,
    chart: {
      window: { value: 24, unit: 'h' },
      header: { showCurrent: true, colorize: true },
      axes: [{ id: 'left' }],
      series: seed.map((entity, i) => ({ entity, fill: i ? 'line' : 'area', axisId: 'left' })),
      ...over,
    },
  });

/** The home's own meters among a few power readings. */
function metersOf(ids: string[], states: HassEntities) {
  const r = energyRoles(ids.map((id) => states[id]));
  return { solar: r.solar?.entity_id, load: r.load?.entity_id, grid: r.grid?.entity_id, battery: r.battery?.entity_id };
}

const DEVICES = 'Devices';
const HOUSE = 'Around the house';
const NUMBERS = 'Numbers and charts';
const LAYOUT = 'Headings and lines';
/** What people mean by "a device": things you can switch or set. */
const CONTROLS = ['light', 'switch', 'fan', 'cover', 'climate', 'media_player', 'lock', 'input_boolean'];

export const CARD_KINDS: CardKind[] = [
  { id: 'group', group: DEVICES, type: 'group', label: 'Group', icon: 'box', seeds: 3, domains: CONTROLS, description: 'Several devices on one card',
    make: (seed) => card({ type: 'group', title: 'Group', entityIds: seed, axis: 'none', span: 2 }) },
  { id: 'card', group: DEVICES, type: 'card', label: 'One device', icon: 'power', seeds: 1, domains: ['light', 'switch', 'fan', 'cover', 'input_boolean'], description: 'A single device by itself',
    make: (seed) => card({ type: 'card', entityIds: seed, span: 1 }) },
  { id: 'volumes', group: DEVICES, type: 'group', label: 'Volumes', icon: 'cast', seeds: 3, domains: ['media_player'], description: 'Every speaker’s volume in one place',
    make: (seed) => card({ type: 'group', title: 'Volumes', entityIds: seed, tile: 'slider', span: 2 }) },
  { id: 'scenes', group: DEVICES, type: 'group', label: 'Scenes', icon: 'sparkles', seeds: 4, domains: ['scene', 'script'], description: 'One tap each',
    make: (seed) => card({ type: 'group', title: 'Scenes', entityIds: seed, axis: 'none' }) },
  { id: 'live-list', group: DEVICES, type: 'list', label: 'What’s on', icon: 'zap', seeds: 3, domains: ['light', 'switch', 'fan'], description: 'Fills itself with whatever is on',
    make: () => card({ type: 'list', title: 'What’s on', entityIds: [], span: 2, source: { include: [{ domain: 'light', state: 'on' }, { domain: 'switch', state: 'on' }, { domain: 'fan', state: 'on' }], hideWhenEmpty: true, sort: 'name' } }) },
  { id: 'list', group: DEVICES, type: 'list', label: 'List', icon: 'box', seeds: 3, description: 'One line for each',
    make: (seed) => card({ type: 'list', title: 'List', entityIds: seed, span: 2 }) },

  { id: 'climate-card', group: HOUSE, type: 'card', label: 'Thermostat', icon: 'thermostat', seeds: 1, domains: ['climate'], description: 'Set the temperature',
    make: (seed) => card({ type: 'card', entityIds: seed, span: 2 }) },
  { id: 'hero', group: HOUSE, type: 'hero', label: 'Big temperature', icon: 'thermometer', seeds: 1, domains: ['climate'], description: 'Readable from across the room',
    make: (seed) => card({ type: 'hero', entityIds: seed, span: 2 }) },
  { id: 'media-card', group: HOUSE, type: 'card', label: 'Music and TV', icon: 'cast', seeds: 1, domains: ['media_player'], description: 'What is playing, with play and pause',
    make: (seed) => card({ type: 'card', entityIds: seed, span: 2 }) },
  { id: 'camera-card', group: HOUSE, type: 'card', label: 'Camera', icon: 'tv', seeds: 1, domains: ['camera'], description: 'A picture from one camera',
    make: (seed) => card({ type: 'card', entityIds: seed, span: 2 }) },
  { id: 'security-board', group: HOUSE, type: 'group', label: 'Doors and locks', icon: 'shield', seeds: 4, domains: ['binary_sensor', 'lock', 'cover'], description: 'Open or shut, at a glance',
    make: (seed) => card({ type: 'group', title: 'Doors and locks', entityIds: seed, tile: 'statusboard' }) },
  { id: 'status-strip', group: HOUSE, type: 'attention', label: 'Needs attention', icon: 'alert-triangle', seeds: 4, domains: ['binary_sensor', 'lock', 'cover'], description: 'Quiet until something is open',
    make: (seed) => card({ type: 'attention', entityIds: seed }) },

  { id: 'stat', group: NUMBERS, type: 'card', label: 'Number', icon: 'activity', seeds: 1, domains: ['sensor', 'number', 'input_number'], numeric: true, description: 'One reading, large',
    make: (seed) => plain('stat', 1, seed) },
  { id: 'gauge', group: NUMBERS, type: 'card', label: 'Dial', icon: 'gauge', seeds: 1, domains: ['sensor', 'number', 'input_number'], numeric: true, description: 'One reading on a round scale',
    make: (seed) => plain('gauge', 1, seed) },
  { id: 'graph-energy', group: NUMBERS, type: 'card', label: 'Made and used', icon: 'zap', seeds: 200, domains: ['sensor'], classes: ['power'], numeric: true, description: 'Your power today, or day by day',
    make: (seed, states) => {
      const parts = metersOf(seed, states);
      return card({ type: 'card', title: 'Made and used', entityIds: Object.values(parts).filter((x) => x !== undefined), options: { graph: 'energy', ...parts } });
    } },
  { id: 'graph-used', group: NUMBERS, type: 'card', label: 'Using the most today', icon: 'zap', seeds: 200, domains: ['sensor'], classes: ['power'], numeric: true, description: 'Longest bar first',
    make: (seed, states) => {
      const sensors = seed.map((id) => states[id]);
      const users = powerUsers(sensors, energyRoles(sensors)).slice(0, 12);
      return card({ type: 'card', title: 'Using the most today', entityIds: users.map((e) => e.entity_id), span: 1, options: { graph: 'used', ...metersOf(seed, states) } });
    } },
  { id: 'graph-rooms', group: NUMBERS, type: 'card', label: 'Rooms today', icon: 'thermometer', seeds: 200, domains: ['sensor'], classes: ['temperature'], numeric: true, description: 'How warm each one is, and has been',
    make: (seed, states) => card({ type: 'card', title: 'Rooms today', entityIds: seed.filter((id) => !OUTSIDE.test(friendly(states[id]))).slice(0, 6), span: 1, options: { graph: 'rooms' } }) },
  { id: 'graph-doors', group: NUMBERS, type: 'card', label: 'Doors, last 24 hours', icon: 'lock-open', seeds: 6, domains: ['binary_sensor', 'cover'], classes: ['door', 'window', 'garage_door', 'opening', 'garage'], description: 'When each one stood open',
    make: (seed) => card({ type: 'card', title: 'Doors, last 24 hours', entityIds: seed, span: 1, options: { graph: 'doors' } }) },
  { id: 'chart', group: NUMBERS, type: 'chart', label: 'Chart', icon: 'activity', seeds: 1, domains: ['sensor'], numeric: true, description: 'The last day, week or month',
    make: (seed) => chart(seed) },
  { id: 'energy-power', group: NUMBERS, type: 'chart', label: 'Chart of two', icon: 'zap', seeds: 2, domains: ['sensor'], numeric: true, description: 'Two readings, one above the other',
    make: (seed) => chart(seed) },
  { id: 'metric-wall', group: NUMBERS, type: 'group', label: 'Small charts', icon: 'activity', seeds: 4, domains: ['sensor'], numeric: true, description: 'Each reading with its own line',
    make: (seed) => card({ type: 'group', title: 'Readings', entityIds: seed, axis: 'metrics' }) },
  { id: 'sensors-by-class', group: NUMBERS, type: 'group', label: 'Readings by kind', icon: 'thermometer', seeds: 5, domains: ['sensor', 'binary_sensor'], description: 'Temperatures together, humidity together',
    make: (seed) => card({ type: 'group', title: 'Readings', entityIds: seed, axis: 'device-class', span: 2 }) },

  { id: 'section', group: LAYOUT, type: 'card', label: 'Heading', icon: 'box', seeds: 0, description: 'A title above some cards',
    make: () => plain('label', 'full', [], { label: 'Heading' }) },
  { id: 'divider', group: LAYOUT, type: 'card', label: 'Line', icon: 'box', seeds: 0, description: 'A thin line, or just a space',
    make: () => plain('divider', 'full', []) },
];

/** The kinds this home has something for: no camera card without a camera. */
export const kindsFor = (preview: PreviewContext) => CARD_KINDS.filter((k) => {
  const ids = k.seeds ? preview.sample(k) : [];
  // A graph may drop some: a home with only a grid meter has nothing to rank.
  return !k.seeds || (ids.length > 0 && (!k.id.startsWith('graph-') || k.make(ids, preview.states).entityIds.length > 0));
});
