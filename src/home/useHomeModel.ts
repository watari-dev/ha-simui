import { useEffect, useState, useSyncExternalStore } from 'react';
import { useEntityKeys, useHassSource } from '../hass/context';
import { fetchRawRegistry, type RawRegistry } from '../dashboard/areas';
import { useDashboard } from '../dashboard/store';
import type { HassSource } from '../types';
import type { Room } from '../dashboard/types';
import { inSteps } from '../inSteps';
import { buildHome, homeSteps, type HomeModel } from './model';

interface Kept { registry?: RawRegistry | null; keys?: number; rooms?: Room[]; model?: HomeModel }
/** Kept per connection, so going back to Rooms or into a room draws at once. */
const kept = new WeakMap<HassSource, Kept>();

/** The first time, before anything is drawn: in steps, so the page is never stuck. */
export async function prepareHome(source: HassSource, rooms: Room[]): Promise<void> {
  const registry = source.registry ?? await fetchRawRegistry(source);
  const keys = source.getKeysVersion?.() ?? 0;
  const model = await inSteps(homeSteps(rooms, { states: source.getStates(), registry }));
  kept.set(source, { registry, keys, rooms, model });
}

/** The home as floors, rooms and lines. `null` while Home Assistant is still answering. */
export function useHomeModel(): HomeModel | null {
  const source = useHassSource();
  const keys = useEntityKeys();
  const { config } = useDashboard();
  const rooms = config?.rooms;
  let k = kept.get(source);
  if (!k) kept.set(source, (k = {}));
  // Home Assistant's own copy follows a device that moves to another room.
  const live = useSyncExternalStore(source.subscribe, () => source.registry);
  if (live && k.registry !== live) { k.registry = live; k.model = undefined; }
  const [, ready] = useState(k.registry !== undefined);
  useEffect(() => {
    if (source.registry) return;
    let here = true;
    void fetchRawRegistry(source).then((r) => { kept.get(source)!.registry = r; if (here) ready(true); });
    return () => { here = false; };
  }, [source]);
  if (k.registry === undefined || !rooms) return null;
  if (!k.model || k.keys !== keys || k.rooms !== rooms) {
    const states = source.getStates();
    // Just after a dropped connection there can be nothing at all for a moment: keep the page.
    if (k.model && !Object.keys(states).length) return k.model;
    k.model = buildHome(rooms, { states, registry: k.registry });
    k.keys = keys;
    k.rooms = rooms;
  }
  return k.model;
}
