import { createContext, useContext, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { gateTo, type Gate } from '../hold';
import type { CallService, HassEntities, HassEntity, HassSource } from '../types';

const Ctx = createContext<HassSource | null>(null);

/**
 * Wrap a source with a memoized **entity-keys version**: a counter that bumps only
 * when an entity is added or removed, changes kind or name, or a group gets other members. Transparent for `useEntity`/`useAggregate`
 * (their per-snapshot comparison is unchanged); it just adds `getKeysVersion` for
 * `useEntityKeys`. One underlying subscription drives it for the provider's lifetime.
 */
function withKeysVersion(inner: HassSource): HassSource {
  const listeners = new Set<() => void>();
  let version = 0;
  let prev: HassEntities | null = null;

  /** What decides where a device shows. Only entities that changed at all are looked at. */
  const sameKind = (a: HassEntity | undefined, b: HassEntity) => a === b || (!!a
    && a.attributes.device_class === b.attributes.device_class
    && a.attributes.friendly_name === b.attributes.friendly_name
    && (a.attributes.entity_id === b.attributes.entity_id || String(a.attributes.entity_id) === String(b.attributes.entity_id)));

  const recompute = () => {
    const now = inner.getStates();
    const before = prev;
    prev = now;
    if (!before || before === now) return;
    const ids = Object.keys(now);
    if (Object.keys(before).length !== ids.length || !ids.every((id) => sameKind(before[id], now[id]))) version++;
  };

  // This changes when a device is added, not when a value moves: look once a second.
  let due: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    due = undefined;
    const before = version;
    recompute();
    if (version !== before) listeners.forEach((l) => l());
  };
  let off: (() => void) | undefined;
  const onInner = () => {
    due ??= setTimeout(check, 1000);
    listeners.forEach((l) => l());
  };

  return {
    subscribe(listener) {
      if (!off) {
        recompute();
        off = inner.subscribe(onInner);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        off?.(); off = undefined;
        clearTimeout(due); due = undefined;
      };
    },
    getStates: inner.getStates,
    callService: inner.callService,
    get connection() { return inner.connection; },
    getKeysVersion: () => version,
    get registry() { return inner.registry; },
    past: inner.past,
    isDark: inner.isDark,
  };
}

export function HassProvider({ source, children }: { source: HassSource; children: ReactNode }) {
  const keyed = useMemo(() => withKeysVersion(source), [source]);
  return <Ctx.Provider value={keyed}>{children}</Ctx.Provider>;
}

/** What a component listens to for states. */
export interface Feed {
  subscribe: HassSource['subscribe'];
  getStates: HassSource['getStates'];
  getKeysVersion?: () => number;
}
const FeedCtx = createContext<Feed | null>(null);
/** For a page that can be held while it is out of sight (`ReadyPages.tsx`). */
export const FeedProvider = FeedCtx.Provider;

export function feedGate(source: HassSource): Feed & Pick<Gate<HassEntities>, 'shut' | 'open' | 'sync'> {
  const { get, subscribe, shut, open, sync } = gateTo({ get: source.getStates, subscribe: source.subscribe });
  // Which entities there are belongs to the states somebody sees.
  let keys: number | null = null;
  const now = () => source.getKeysVersion?.() ?? 0;
  return {
    subscribe, getStates: get, getKeysVersion: () => keys ?? now(),
    shut: () => { keys ??= now(); shut(); },
    open: () => { keys = null; open(); },
    sync: () => { if (keys !== null) keys = now(); sync(); },
  };
}

/** The states a component follows: its page's, which may be held, or else Home Assistant's own. */
export function useFeed(): Feed {
  const held = useContext(FeedCtx);
  const source = useHassSource();
  return held ?? source;
}

export function useHassSource(): HassSource {
  const s = useContext(Ctx);
  if (!s) throw new Error('useHassSource must be used inside <HassProvider>');
  return s;
}

/** Subscribe to ONE entity. Re-renders only when that entity's object changes. */
export function useEntity(entityId: string): HassEntity | undefined {
  const feed = useFeed();
  return useSyncExternalStore(feed.subscribe, () => feed.getStates()[entityId]);
}

const ZERO_VERSION = () => 0;

/**
 * Subscribe to the entity-key SET only: returns a version that bumps when an entity
 * is added/removed, and stays referentially stable across value ticks. Surface
 * builders memoize on this instead of re-rendering every tick — read the live map
 * lazily via `useHassSource().getStates()` inside the keyed memo. Replaces the
 * per-render `Object.keys(states).sort().join()` signature.
 */
export function useEntityKeys(): number {
  const feed = useFeed();
  return useSyncExternalStore(feed.subscribe, feed.getKeysVersion ?? ZERO_VERSION);
}

/**
 * A derived primitive (number / string / boolean). Because the snapshot is a
 * primitive, the component re-renders only when the derived VALUE changes —
 * ideal for ambient aggregates (e.g. "how many lights are on").
 *
 * `deps` (optional) — the entity ids this aggregate reads. When given, `compute`
 * is SKIPPED on ticks where none of those entities changed identity (HA preserves
 * the object for an unchanged entity), returning the cached value instead. This
 * keeps an expensive aggregate (string-building, a full `resolveSource` scan) off
 * the critical path when an UNRELATED entity ticks — the common case on a big home.
 * Omit `deps` for a cheap aggregate (the skip-check would cost as much as the
 * compute) — then it computes every tick exactly as before.
 */
export function useAggregate<T extends string | number | boolean>(
  compute: (states: HassEntities) => T,
  deps?: readonly (string | undefined)[],
): T {
  const feed = useFeed();
  const cache = useRef<{ refs: (HassEntity | undefined)[]; value: T; compute: unknown } | null>(null);

  const getSnapshot = (): T => {
    const states = feed.getStates();
    if (!deps) return compute(states);
    const prev = cache.current;
    // A render brings a new `compute` (another tab, another room): work it out again.
    let changed = !prev || prev.compute !== compute || prev.refs.length !== deps.length;
    if (!changed && prev) {
      for (let i = 0; i < deps.length; i++) {
        const id = deps[i];
        if ((id ? states[id] : undefined) !== prev.refs[i]) { changed = true; break; }
      }
    }
    if (!changed && prev) return prev.value;
    const refs = deps.map((id) => (id ? states[id] : undefined));
    const value = compute(states);
    cache.current = { refs, value, compute };
    return value;
  };

  return useSyncExternalStore(feed.subscribe, getSnapshot);
}

export function useCallService(): CallService {
  return useHassSource().callService;
}

export type ConnectionStatus = 'live' | 'reconnecting';

/**
 * Observe the HA websocket and report whether it is `'live'` or `'reconnecting'`.
 * The Connection emits `'ready'` (back online) and `'disconnected'` /
 * `'reconnect-error'` (dropped) and exposes `.connected`. When there is no
 * connection (dev/mock), we report `'live'` — nothing to reconnect to.
 */
export function useConnectionStatus(): ConnectionStatus {
  const source = useHassSource();
  const conn = source.connection;

  const subscribe = (listener: () => void) => {
    if (!conn) return () => {};
    conn.addEventListener('ready', listener);
    conn.addEventListener('disconnected', listener);
    conn.addEventListener('reconnect-error', listener);
    return () => {
      conn.removeEventListener('ready', listener);
      conn.removeEventListener('disconnected', listener);
      conn.removeEventListener('reconnect-error', listener);
    };
  };

  const getSnapshot = (): ConnectionStatus => (!conn || conn.connected ? 'live' : 'reconnecting');

  return useSyncExternalStore(subscribe, getSnapshot);
}
