// Small rules about a saved card, kept apart from the store.
import type { DashboardConfig } from '../dashboard/types';
import type { Route } from '../dashboard/store';
import type { BlockConfig, TileConfig } from './types';

export const surfaceKey = (route: Route): string => (route.kind === 'home' ? 'home' : `${route.kind}:${route.id}`);

/** The saved cards of a page, or null when the page has no copy of its own yet. */
export function savedBlocks(config: DashboardConfig | null, route: Route): BlockConfig[] | null {
  if (!config) return null;
  if (route.kind === 'room') return (config.rooms.find((r) => r.id === route.id)?.blocks ?? []) as BlockConfig[];
  const own = config.overrides?.[route.kind === 'home' ? 'home' : `category:${route.id}`];
  return own ? (own.blocks as BlockConfig[]) : null;
}

/** Nothing set means "the usual", so empty values are never saved. */
export function prune(tile: TileConfig): TileConfig {
  const empty = (v: unknown) => v == null || v === '' || (typeof v === 'object' && Object.keys(v).length === 0);
  return Object.fromEntries(Object.entries(tile).filter(([, v]) => !empty(v))) as TileConfig;
}
