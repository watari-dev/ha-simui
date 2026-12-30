import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useCallService, useHassSource } from '../hass/context';
import type { HassEntity } from '../types';
import { isDead } from './status';

/**
 * The entity behind a line. Usually one; for a set we made ourselves ("Bedside Lamps"
 * from two lamps) a merged view: on if any is on, brightness averaged over the lit ones.
 */
export function useLineEntity(ids: string[]): HassEntity | undefined {
  const source = useHassSource();
  const cache = useRef<{ refs: (HassEntity | undefined)[]; value: HassEntity | undefined }>(undefined);
  return useSyncExternalStore(source.subscribe, () => {
    const states = source.getStates();
    if (ids.length === 1) return states[ids[0]];
    const refs = ids.map((id) => states[id]);
    const prev = cache.current;
    if (prev && prev.refs.length === refs.length && prev.refs.every((r, i) => r === refs[i])) return prev.value;
    const live = refs.filter((e): e is HassEntity => !isDead(e));
    const on = live.filter((e) => !['off', 'closed', 'idle'].includes(e.state));
    const lead = on[0] ?? live[0] ?? refs[0];
    const mean = (key: string) => {
      const v = on.map((e) => Number(e.attributes[key])).filter(Number.isFinite);
      return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : lead?.attributes[key];
    };
    const value = lead && {
      ...lead,
      attributes: { ...lead.attributes, brightness: mean('brightness'), current_position: mean('current_position'), percentage: mean('percentage') },
    };
    cache.current = { refs, value };
    return value;
  });
}

/** Send a command to everything behind the line. */
export function useLineCall(ids: string[]) {
  const call = useCallService();
  return useCallback(
    // Home Assistant shows its own message when a command fails. `false` tells the control
    // to go back to what is true.
    (domain: string, service: string, data?: Record<string, unknown>): Promise<boolean> =>
      Promise.resolve(call(domain, service, data, { entity_id: ids.length === 1 ? ids[0] : ids })).then(() => true, () => false),
    [call, ids],
  );
}

/** Right-click, or press and hold. The press that a finger ends a hold with is swallowed. */
export function useHold(open: (x: number, y: number) => void) {
  const timer = useRef<number>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return {
    handlers: {
      onClickCapture: (e: React.MouseEvent) => {
        if (!held.current) return;
        held.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        cancel();
        if (!held.current) open(e.clientX, e.clientY); // Android sends one after a hold too
      },
      onTouchStart: (e: React.TouchEvent) => {
        const t = e.touches[0];
        start.current = { x: t.clientX, y: t.clientY };
        held.current = false;
        cancel();
        if (e.touches.length > 1 || (e.target as HTMLElement).closest('[role=slider], .sh-bolt')) return;
        timer.current = window.setTimeout(() => { held.current = true; open(start.current.x, start.current.y); }, 500);
      },
      onTouchMove: (e: React.TouchEvent) => {
        const t = e.touches[0];
        if (Math.hypot(t.clientX - start.current.x, t.clientY - start.current.y) > 8) cancel();
      },
      // Without this the browser follows a hold with a mouse press, which closes the menu.
      onTouchEnd: (e: React.TouchEvent) => { cancel(); if (held.current && e.cancelable) e.preventDefault(); },
      onTouchCancel: cancel,
    },
  };
}
