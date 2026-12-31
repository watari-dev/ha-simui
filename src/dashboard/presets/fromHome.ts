// "Customise this page" starts from what the page showed: the same rooms, the same few lines,
// under the same names. Not every bulb in the house.
import { TABS, type HomeModel, type Line } from '../../home/model';
import type { Block } from '../types';
import { blockId } from './index';

export function tabBlocks(model: HomeModel, tab: string): Block[] {
  const kinds = TABS[tab] ?? [];
  const card = (key: string, title: string, lines: Line[]): Block[] => {
    if (!lines.length) return [];
    // One speaker known twice is one line. Lamps that share a line are listed one by one.
    const ids = lines.flatMap((l) => (l.kind === 'media' ? l.ids.slice(0, 1) : l.ids));
    const tiles = Object.fromEntries(lines.filter((l) => l.kind === 'media' || l.ids.length === 1).map((l) => [l.ids[0], { name: l.name }]));
    return [{ id: blockId(`tab-${tab}`, key), type: 'group', title, axis: 'none', entityIds: ids, tiles, span: 1 } as Block];
  };
  const whole = kinds.includes('climate')
    ? [...model.house.filter((l) => l.kind === 'climate'), ...model.floors.flatMap((f) => f.climate.map((l) => ({ ...l, name: `${f.name} ${l.name}` })))]
    : [];
  return [
    ...card('house', 'Whole home', whole),
    ...model.floors.flatMap((f) => f.rooms).filter((r) => !r.aside)
      .flatMap((r) => card(r.id, r.name, r.lines.filter((l) => kinds.includes(l.kind) && !l.quiet && !r.hiddenLines.includes(l.key)))),
  ];
}
