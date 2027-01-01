import type { HassEntities } from '../types';

/** A heater that Home Assistant calls a light. A room's lights go off with it, and never on. */
export const HEATS = /\bheat(ing)?[ _]?lamp|\b(infrared|radiant)\b|\bheater\b/i;
const isWarmer = (id: string) => HEATS.test(id.replace(/_/g, ' '));

/** Which lights shone when a room, or the whole home, was switched off from here. Kept for this visit only. */
const wasOn = new Map<string, boolean>();

export const remember = (ids: string[], states: HassEntities): void => ids.forEach((id) => wasOn.set(id, states[id]?.state === 'on'));

/** The lights a room's switch brings back: the last ones that shone, else all of them. */
export function bringBack(ids: string[], alive: (id: string) => boolean): string[] {
  const live = ids.filter((id) => alive(id) && !isWarmer(id));
  const last = live.filter((id) => wasOn.get(id));
  return last.length ? last : live.length ? live : ids.filter((id) => !isWarmer(id));
}
