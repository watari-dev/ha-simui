import { friendly } from '../util';
import type { HassEntities } from '../types';
import type { BlockConfig } from './types';

const PLAIN: Record<string, string> = { group: 'Group', list: 'List', chart: 'Chart', hero: 'Headline', card: 'Card', attention: 'Needs attention' };
const DISPLAY: Record<string, string> = { stat: 'Number', gauge: 'Dial', label: 'Heading', divider: 'Line' };

/** What to call a card in the editor: its own title, else the device on it, else its kind. */
export function cardName(block: BlockConfig, states: HassEntities): string {
  const own = block.title || block.chart?.title || block.options?.label;
  if (own) return own;
  const only = (block.entityIds.length === 1 && !block.options?.graph) || block.type === 'chart' ? states[block.entityIds[0]] : undefined;
  if (only) return block.tiles?.[only.entity_id]?.name || friendly(only);
  return (block.options?.graph && 'Graph') || DISPLAY[block.options?.statVariant ?? ''] || PLAIN[block.type] || 'Card';
}
