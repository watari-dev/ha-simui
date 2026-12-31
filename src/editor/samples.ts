// Which of the home's devices fill a new card, a ready-made page and their pictures.

import { domainOf, friendly } from '../util';
import { isStatusLight } from '../home/names';
import type { AreaMap, RegistryMeta } from '../dashboard/areas';
import { isPrimaryEntity } from '../dashboard/areas';
import type { HassEntities } from '../types';
import { isGuarded } from '../dashboard/rows/guard';
import type { CardKind, PreviewContext } from './types';

const DEAD = new Set(['unavailable', 'unknown', '']);
/** Cards that only say open or shut. Every other new card starts without locks and garage doors. */
const SAYS_ONLY = new Set(['security-board', 'status-strip', 'graph-doors']);
const OPENS = new Set(['door', 'window', 'garage_door', 'opening', 'motion', 'occupancy', 'lock']);

/** Devices that work and that a person would know by name. */
export function goodIds(states: HassEntities, registry: RegistryMeta | undefined): string[] {
  return Object.keys(states).filter((id) => {
    const e = states[id];
    // A scene's state is when it last ran: "unknown" only means never.
    const works = !DEAD.has(e.state) || (/^(scene|script)\./.test(id) && e.state === 'unknown');
    return works && isPrimaryEntity(id, e, registry?.[id]) && !(id.startsWith('light.') && isStatusLight(friendly(e)));
  });
}

/** Devices already on the page come first, then the rest of their rooms. */
export function buildPreviewContext(
  states: HassEntities, registry: RegistryMeta | undefined, areas: AreaMap | undefined, onPage: string[],
): PreviewContext {
  const near = new Set(onPage);
  const rooms = new Set(onPage.map((id) => areas?.[id]?.areaId).filter(Boolean));
  const rank = (id: string) => (near.has(id) ? 0 : rooms.has(areas?.[id]?.areaId) ? 1 : 2);
  const ids = goodIds(states, registry).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  return {
    states,
    sample: (kind: CardKind) => {
      const fits = (id: string) =>
        (!kind.domains || kind.domains.includes(domainOf(id)))
        && (SAYS_ONLY.has(kind.id) || !isGuarded(id, states))
        && (!kind.classes || kind.classes.includes(String(states[id].attributes.device_class)))
        && (domainOf(id) !== 'binary_sensor' || OPENS.has(String(states[id].attributes.device_class)))
        && (!kind.numeric || (!!states[id].attributes.unit_of_measurement && Number.isFinite(Number(states[id].state))));
      // The kind's own order: a slider card starts with lamps before blinds.
      const order = (id: string) => kind.domains?.indexOf(domainOf(id)) ?? 0;
      const idle = (id: string) => Number(['off', 'closed', 'idle'].includes(states[id].state));
      return ids.filter(fits).sort((a, b) => rank(a) - rank(b) || order(a) - order(b) || idle(a) - idle(b)).slice(0, kind.seeds);
    },
  };
}
