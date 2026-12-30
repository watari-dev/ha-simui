// What a camera's caption says, and the slow clock that keeps it true.

import { useSyncExternalStore } from 'react';
import type { HassEntities } from '../types';
import type { CameraInfo } from './list';

/** A picture younger than this needs no age: the next one is on its way. */
export const FRESH = 30_000;
/** A camera that drops out for less than this keeps its picture. */
export const GRACE = 60_000;
/** After this, old movement is not news. */
const RECENT = 15 * 60_000;

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "10 s", "2 min", "3 hours", "7 months" */
export function span(ms: number): string {
  const s = Math.max(0, ms / 1000);
  if (s < 60) return `${Math.max(5, Math.floor(s / 5) * 5)} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return count(Math.floor(s / 3600), 'hour');
  const days = Math.floor(s / 86400);
  if (days < 60) return count(days, 'day');
  return days < 730 ? count(Math.floor(days / 30), 'month') : count(Math.floor(days / 365), 'year');
}

/** What the device last noticed: `ring:<time>`, `motion:<time>`, or time 0 for "right now". */
export function noticed(cam: CameraInfo, states: HassEntities): string {
  const latest = (ids: string[]) => {
    let at = -1;
    for (const id of ids) {
      const e = states[id];
      if (!e || e.state === 'unavailable' || e.state === 'unknown') continue;
      if (e.state === 'on') return 0;
      const changed = Date.parse(id.startsWith('event.') ? e.state : e.last_changed);
      // Sensor and camera changed in the same moment: the device came back, nothing moved.
      const back = !id.startsWith('event.') && Math.abs(changed - Date.parse(states[cam.id]?.last_changed ?? '')) < 5000;
      if (!back && changed > at) at = changed;
    }
    return at;
  };
  const ring = latest(cam.ring);
  const motion = latest(cam.motion);
  if (ring === 0 || (ring > 0 && motion !== 0 && ring >= motion - 60_000)) return `ring:${ring}`;
  return motion >= 0 ? `motion:${motion}` : '';
}

export type Tone = 'motion' | 'live' | '';

/** `motion|Motion now` */
export function noticedText(raw: string, now: number): string {
  const [kind, t] = raw.split(':');
  const ago = now - Number(t);
  if (!raw || (t !== '0' && ago > RECENT)) return '';
  if (t === '0') return kind === 'ring' ? 'Someone is at the door' : 'Motion now';
  const when = ago < 60_000 ? 'just now' : `${span(ago)} ago`;
  return kind === 'ring' ? `Someone rang ${when}` : `Motion ${when}`;
}

export const isNow = (raw: string) => raw.endsWith(':0');

// One clock for every caption. It stops when nothing is listening or the page is hidden.
const listeners = new Set<() => void>();
let timer: number | undefined;
const beat = () => listeners.forEach((f) => f());
const run = () => {
  window.clearInterval(timer);
  timer = listeners.size && !document.hidden ? window.setInterval(beat, 5000) : undefined;
};
const onVisible = () => { run(); if (!document.hidden) beat(); };
const subscribe = (f: () => void) => {
  if (!listeners.size) document.addEventListener('visibilitychange', onVisible);
  listeners.add(f);
  if (listeners.size === 1) run();
  return () => {
    listeners.delete(f);
    if (!listeners.size) { run(); document.removeEventListener('visibilitychange', onVisible); }
  };
};

/** A text, number or flag that changes with time. Redraws only when its value does. */
export function useTimed<T extends string | number | boolean>(read: (now: number) => T): T {
  return useSyncExternalStore(subscribe, () => read(Date.now()));
}
