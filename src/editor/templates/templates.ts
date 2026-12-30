// Ready-made pages, filled with this home's own devices. Each returns finished cards and
// leaves out what the home does not have, so a page looks right with 3 devices or 280.

import type { HassEntities } from '../../types';
import { byText, domainOf, friendly, uid } from '../../util';
import type { BlockConfig } from '../types';

export interface TemplateContext {
  states: HassEntities;
  /** Working devices, without settings, diagnostics or status lights. */
  ids: string[];
  /** Rooms are known, so long groups can be split by room. */
  rooms: boolean;
}

export interface PageTemplate {
  id: string;
  name: string;
  description: string;
  build: (ctx: TemplateContext) => BlockConfig[];
}

type Cards = (BlockConfig | null | false | undefined)[];
const page = (...cards: Cards) => cards.filter((c): c is BlockConfig => !!c);
const card = (over: Partial<BlockConfig> & Pick<BlockConfig, 'type' | 'entityIds'>): BlockConfig => ({ id: uid(), span: 'full', ...over });
/** The card only if it has something on it. */
const filled = (over: Parameters<typeof card>[0]) => over.entityIds.length > 0 && card(over);

const of = ({ states, ids }: TemplateContext, domains: string[], classes?: string[]) =>
  ids
    .filter((id) => domains.includes(domainOf(id)) && (!classes || classes.includes(String(states[id].attributes.device_class))))
    .sort((a, b) => byText(friendly(states[a]), friendly(states[b])));

const readings = (c: TemplateContext, classes: string[]) => of(c, ['sensor'], classes).filter((id) => Number.isFinite(Number(c.states[id].state)));

const scenes = (c: TemplateContext, most = 8) => filled({ type: 'group', title: 'Scenes', axis: 'none', entityIds: of(c, ['scene', 'script']).slice(0, most) });
const temperature = (c: TemplateContext) => filled({ type: 'hero', entityIds: of(c, ['climate']).slice(0, 1), span: 2 });
const attention = (c: TemplateContext) =>
  filled({ type: 'attention', entityIds: [...of(c, ['binary_sensor'], ['door', 'window', 'garage_door', 'opening']), ...of(c, ['lock'])].slice(0, 12) });
const whatsOn = (span: BlockConfig['span'] = 2) => card({
  type: 'list', title: 'What’s on', entityIds: [], span,
  source: { include: [{ domain: 'light', state: 'on' }, { domain: 'switch', state: 'on' }, { domain: 'fan', state: 'on' }, { domain: 'media_player', state: 'playing' }], sort: 'name', hideWhenEmpty: true },
});
const chart = (id: string | undefined, span: BlockConfig['span'] = 'full') => !!id && card({
  type: 'chart', entityIds: [id], span,
  chart: { window: { value: 24, unit: 'h' }, header: { showCurrent: true, colorize: true }, axes: [{ id: 'left' }], series: [{ entity: id, fill: 'area', axisId: 'left' }] },
});
const group = (title: string, entityIds: string[], over: Partial<BlockConfig> = {}) => filled({ type: 'group', title, axis: 'none', entityIds, ...over });

export const TEMPLATES: PageTemplate[] = [
  {
    id: 'minimal', name: 'Quiet', description: 'The temperature, your scenes and what is on. Nothing more.',
    build: (c) => page(temperature(c), whatsOn(), scenes(c, 6)),
  },
  {
    id: 'standard', name: 'Everyday', description: 'Scenes, what needs a look, what is on, and one chart.',
    build: (c) => page(attention(c), scenes(c), whatsOn(), chart(readings(c, ['power'])[0] ?? readings(c, ['temperature'])[0], 2)),
  },
  {
    id: 'family-hub', name: 'Family screen', description: 'Who is home, scenes, music, and open doors.',
    build: (c) => page(group('Who’s home', of(c, ['person']), { span: 2 }), group('Music and TV', of(c, ['media_player']).slice(0, 6), { span: 2 }), scenes(c), attention(c)),
  },
  {
    id: 'wall-tablet', name: 'Wall tablet', description: 'Large sliders and scenes for a screen by the door.',
    build: (c) => page(scenes(c, 6), group('Lights', of(c, ['light']).slice(0, 12), { tile: 'slider' }), temperature(c), group('Blinds', of(c, ['cover']).slice(0, 8), { span: 2 })),
  },
  {
    id: 'power-user', name: 'Numbers', description: 'Charts and readings, side by side.',
    build: (c) => page(
      chart(readings(c, ['power'])[0], 2), chart(readings(c, ['temperature'])[0], 2),
      group('Readings', readings(c, ['temperature', 'humidity', 'power', 'carbon_dioxide', 'pm25', 'illuminance']).slice(0, 12), { axis: 'metrics' }),
    ),
  },
  {
    id: 'by-category', name: 'Everything by kind', description: 'A card for the lights, one for the blinds, and so on.',
    build: (c) => page(
      group('Lights', of(c, ['light']).slice(0, 40), { axis: c.rooms ? 'room' : 'none', span: 2 }),
      group('Climate', of(c, ['climate', 'fan']).slice(0, 12), { span: 2 }),
      group('Blinds', of(c, ['cover']).slice(0, 12), { span: 2 }),
      group('Music and TV', of(c, ['media_player']).slice(0, 12), { span: 2 }),
      group('Switches', of(c, ['switch']).slice(0, 20), { axis: c.rooms ? 'room' : 'none', span: 2 }),
    ),
  },
];
