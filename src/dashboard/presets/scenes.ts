import type { PresetContext, Surface } from './index';
import { blockId, ofDomain } from './index';

/** Every scene, then every script. A scene nobody has used yet says "unknown", and still works. */
export function buildScenes({ states, registry }: PresetContext): Surface {
  const surface: Surface = { blocks: [] };
  for (const [domain, title] of [['scene', 'Scenes'], ['script', 'Scripts']]) {
    const ids = ofDomain(states, domain, registry).filter((e) => e.state !== 'unavailable').map((e) => e.entity_id);
    if (ids.length) surface.blocks.push({ id: blockId(`scenes-${domain}`), type: 'group', title, entityIds: ids, span: 'full', options: { limit: 30 } } as Surface['blocks'][number]);
  }
  return surface;
}
