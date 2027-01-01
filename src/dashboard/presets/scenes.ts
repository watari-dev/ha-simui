import type { PresetContext, Surface } from './index';
import { blockId, ofDomain } from './index';

/**
 * Every scene, then every script. A scene nobody has used yet says "unknown", and still works. A script that
 * wants to be told something first is for automations: run without it, it fails or does nothing.
 */
export function buildScenes({ states, registry, asks }: PresetContext): Surface {
  const surface: Surface = { blocks: [] };
  for (const [domain, title] of [['scene', 'Scenes'], ['script', 'Scripts']]) {
    const ids = ofDomain(states, domain, registry).filter((e) => e.state !== 'unavailable' && !asks?.(e.entity_id)).map((e) => e.entity_id);
    if (ids.length) surface.blocks.push({ id: blockId(`scenes-${domain}`), type: 'group', title, entityIds: ids, span: 'full', options: { limit: domain === 'script' ? 6 : 30 } } as Surface['blocks'][number]);
  }
  return surface;
}
