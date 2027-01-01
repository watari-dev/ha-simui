// Devices that Home Assistant knows under several names.
//
// A fan heater is a fan and a thermostat. An air conditioner that serves several floors is a
// thermostat for the unit, and one more for each vent. A person sees one machine in both cases,
// and some of the extra controls do not do what they say when they stand alone.

import type { EntityRegistryEntry, RawRegistry } from '../dashboard/areas';
import type { HassEntities, HassSource } from '../types';
import { byText, domainOf, friendly } from '../util';
import { zoneName } from './ac';
import { leavesOf } from './curate';

export interface Kin {
  /** fan → the thermostat that is its heater, and back. */
  heaterOf: Map<string, string>;
  fanOf: Map<string, string>;
  /** fan → its "Night mode" switch. */
  nightOf: Map<string, string>;
  /** air conditioner → its zones, and back. */
  zonesOf: Map<string, string[]>;
  acOf: Map<string, string>;
  /** Blinds that are only ever told what to do. */
  deaf: Set<string>;
}

export const NO_KIN: Kin = { heaterOf: new Map(), fanOf: new Map(), nightOf: new Map(), zonesOf: new Map(), acOf: new Map(), deaf: new Set() };

/** Every one of them says "cool", and none has anything to cool with: that mode is only the fan. */
const ONLY_BLOWS = /dyson/i;
/** Radio blinds that never answer. Their integration says "50%", so that both arrows stay lit. */
const NEVER_SAYS = new Set(['neosmartblinds']);

export function kinOf(registry: RawRegistry | null | undefined, states: HassEntities): Kin {
  if (!registry) return NO_KIN;
  const kin: Kin = { heaterOf: new Map(), fanOf: new Map(), nightOf: new Map(), zonesOf: new Map(), acOf: new Map(), deaf: new Set() };
  const seen = (e: EntityRegistryEntry) => e.hidden_by == null && e.disabled_by == null && !!states[e.entity_id];
  const on = new Map<string, EntityRegistryEntry[]>();
  for (const e of registry.entities) {
    if (e.platform && NEVER_SAYS.has(e.platform)) kin.deaf.add(e.entity_id);
    if (!e.device_id || !/^(climate|fan|switch)\./.test(e.entity_id) || !seen(e)) continue;
    const had = on.get(e.device_id);
    if (had) had.push(e); else on.set(e.device_id, [e]);
  }
  for (const d of registry.devices) {
    const here = on.get(d.id);
    if (!here) continue;
    const of = (domain: string) => here.filter((e) => domainOf(e.entity_id) === domain).map((e) => e.entity_id);
    const [climate, ...others] = of('climate');
    if (!climate || others.length) continue;

    const fans = of('fan');
    const modes = (states[climate].attributes.hvac_modes as string[] | undefined) ?? [];
    if (fans.length === 1 && (ONLY_BLOWS.test(d.manufacturer ?? '') || (modes.includes('heat') && modes.every((m) => ['off', 'heat', 'fan_only'].includes(m))))) {
      kin.heaterOf.set(fans[0], climate);
      kin.fanOf.set(climate, fans[0]);
      const night = of('switch').find((id) => /night_?mode$/.test(id));
      if (night) kin.nightOf.set(fans[0], night);
    }

    const above = d.via_device_id ? (on.get(d.via_device_id) ?? []).filter((e) => domainOf(e.entity_id) === 'climate') : [];
    if (above.length === 1) {
      const ac = above[0].entity_id;
      kin.acOf.set(climate, ac);
      kin.zonesOf.set(ac, [...(kin.zonesOf.get(ac) ?? []), climate]);
    }
  }
  // From the ground up, like the list of rooms. A zone with a name of its own comes after them.
  const floors = [...registry.floors].sort((a, b) => (a.level ?? 0) - (b.level ?? 0)).map((f) => f.name.toLowerCase());
  const level = (id: string) => (floors.indexOf(zoneName(states[id], id).toLowerCase()) + 99) % 99;
  for (const zones of kin.zonesOf.values()) zones.sort((a, b) => level(a) - level(b) || byText(friendly(states[a]), friendly(states[b])));
  return kin;
}

const kept = new WeakMap<HassSource, { registry: RawRegistry; keys: number; kin: Kin }>();

/** The same, worked out once until a device comes or goes. */
export function kinFor(source: HassSource, registry = source.registry): Kin {
  const had = kept.get(source);
  if (!registry) return had?.kin ?? NO_KIN;
  const keys = source.getKeysVersion?.() ?? 0;
  if (had?.registry === registry && had.keys === keys) return had.kin;
  const kin = kinOf(registry, source.getStates());
  kept.set(source, { registry, keys, kin });
  return kin;
}

/** Whether nobody knows where a blind is: it stands at the made-up half way, or it says that it guesses. */
export function guesses(id: string, states: HassEntities, kin: Kin): boolean {
  if (states[id]?.attributes.assumed_state === true) return true;
  const each = leavesOf(id, states);
  return each.length > 0 && each.every((x) => kin.deaf.has(x) && Number(states[x]?.attributes.current_position) === 50);
}
