import type { HassEntities } from '../types';

/** Which lights shone when a room, or the whole home, was switched off from here. Kept for this visit only. */
const wasOn = new Map<string, boolean>();

export const remember = (ids: string[], states: HassEntities): void => ids.forEach((id) => wasOn.set(id, states[id]?.state === 'on'));

/** The lights a room's switch brings back: the last ones that shone, else all of them. */
export function bringBack(ids: string[], alive: (id: string) => boolean): string[] {
  const live = ids.filter(alive);
  const last = live.filter((id) => wasOn.get(id));
  return last.length ? last : live.length ? live : ids;
}
