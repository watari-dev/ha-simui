import { useEffect, useState } from 'react';
import type { HassSource } from '../../types';
import { useHassSource } from '../../hass/context';
import { prettyState } from '../../util';
import { fetchRawRegistry, type DeviceRegistryEntry, type EntityRegistryEntry } from '../areas';

// What the registries hold beyond the few fields areas.ts joins on.
type Entity = EntityRegistryEntry & { platform?: string | null };
type Device = DeviceRegistryEntry & { name?: string | null; name_by_user?: string | null; model?: string | null; manufacturer?: string | null };

/** [name, value] pairs: the device this belongs to and what brought it into Home Assistant. */
async function factsOf(source: HassSource, entityId: string): Promise<[string, string][]> {
  const raw = await fetchRawRegistry(source);
  const entry = raw?.entities.find((x) => x.entity_id === entityId) as Entity | undefined;
  const device = entry?.device_id ? raw?.devices.find((d) => d.id === entry.device_id) as Device | undefined : undefined;
  const made = [device?.manufacturer, device?.model].filter(Boolean).join(' ');
  return ([
    ['Device', device?.name_by_user || device?.name || ''],
    ['Made by', made],
    ['Connected through', entry?.platform ? prettyState(entry.platform) : ''],
  ] as [string, string][]).filter(([, v]) => v);
}

export function useDeviceFacts(entityId: string): [string, string][] {
  const source = useHassSource();
  const [facts, setFacts] = useState<[string, string][]>([]);
  useEffect(() => {
    let live = true;
    void factsOf(source, entityId).then((f) => { if (live) setFacts(f); });
    return () => { live = false; };
  }, [source, entityId]);
  return facts;
}
