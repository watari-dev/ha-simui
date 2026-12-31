import { useCallback, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { arrayMove } from '../util';
import { useEntityKeys, useHassSource } from '../hass/context';
import type { Block, DashboardConfig, HomeLook, Room } from './types';
import { makeNavigation, type Navigation, type Place, type Route } from './navigation';
import { holdable, type Holdable } from '../hold';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { addNewRooms, generateDefault } from './generateDefault';
import { resolveAreas, resolveRegistryMeta } from './areas';
import { loadDashboard, watchDashboard } from './storage';
import { useSaving } from './useSaving';
import { uid } from '../util';
import { OTHER } from '../home/model';
import { prepareHome } from '../home/useHomeModel';
import { breath } from '../inSteps';

/** Devices that Home Assistant has in no area. */
export const OTHER_ROOM: Room = { id: OTHER, name: 'Not in a room', areaId: null, blocks: [] };

export type { Route };

export interface DashboardCtx extends Navigation {
  config: DashboardConfig | null;
  editing: boolean;
  setEditing: (v: boolean) => void;
  /** Change the cards of one page — the editor store flushes dirtyBlocks through this. */
  mutateBlocks: (route: Route, fn: (blocks: Block[]) => Block[]) => void;
  /** Snapshot a generated category surface into a persisted, editable override. */
  createOverride: (categoryId: string, blocks: Block[]) => void;
  /** Drop a category override → back to the live preset. */
  resetOverride: (categoryId: string) => void;
  /** Snapshot the generated Home summary into an editable override, and drop it. */
  createHomeOverride: (blocks: Block[]) => void;
  resetHomeOverride: () => void;
  /** Change a room's own settings (hidden, hidden lines, standard or edited page). */
  patchRoom: (id: string, patch: Partial<Omit<Room, 'id'>>) => void;
  /** What Home shows: cameras, and which scenes. */
  patchHome: (patch: HomeLook) => void;
  /** Put one room where another one is. */
  moveRoom: (id: string, overId: string) => void;
}

// Both contexts hold something that never changes. What does change is listened to, so a page
// that waits out of sight can be held (`ReadyPages.tsx`).
const Ctx = createContext<Holdable<DashboardCtx> | null>(null);
/** For a page, which gets one it can hold. */
export const DashboardStore = Ctx.Provider;
const PlaceCtx = createContext<{ place: Place; land: () => void } | null>(null);

export function useDashboardStore(): Holdable<DashboardCtx> {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDashboard must be used inside <DashboardProvider>');
  return v;
}
export function useDashboard(): DashboardCtx {
  const store = useDashboardStore();
  return useSyncExternalStore(store.subscribe, store.get);
}

/** For something that asks where we are only when it needs to know. */
export const usePlaceNow = () => usePlace().place;
const usePlace = () => {
  const v = useContext(PlaceCtx);
  if (!v) throw new Error('useRoute must be used inside <DashboardProvider>');
  return v;
};
/** The address. Only for what stands around the pages: a page knows its own from `usePageRoute`. */
export function useRoute(): Route {
  const { place } = usePlace();
  return useSyncExternalStore(place.subscribe, place.route);
}
/** What is open over the page. */
export function useSheetId(): string | null {
  const { place } = usePlace();
  return useSyncExternalStore(place.subscribe, place.sheet);
}
/** Whether one certain thing is open: draws again only when that changes. */
export function useIsOpen(id: string): boolean {
  const { place } = usePlace();
  return useSyncExternalStore(place.subscribe, () => place.sheet() === id);
}
/** Where a page starts: call it from what holds the pages. */
export const useLanding = () => usePlace().land;

export function DashboardProvider({ children }: { children: ReactNode }) {
  const source = useHassSource();
  const [config, setConfig] = useState<DashboardConfig | null>(null);
  const later = useRef<Holdable<DashboardCtx>>(undefined);
  // Straight into the store: the editor starts in the same moment, and stops when it finds this off.
  const setEditing = useCallback((editing: boolean) => { const s = later.current; if (s && s.get().editing !== editing) s.set({ ...s.get(), editing }); }, []);
  const [nav] = useState(() => makeNavigation(() => setEditing(false)));
  useEffect(() => nav.start(), [nav]);
  // The config as Home Assistant has it. Only something different from it is worth saving.
  const known = useRef<DashboardConfig | null>(null);
  /** The registries, once Home Assistant has sent them: what a new home is made of. */
  const made = useRef<() => DashboardConfig>(undefined);
  /** A saved home keeps every edit and gains the rooms added in Home Assistant since. */
  const own = (c: DashboardConfig | null) => { const fresh = made.current!(); return c ? addNewRooms(c, fresh) : fresh; };
  const show = useCallback((c: DashboardConfig | null) => {
    if (!made.current) return;
    known.current = own(c);
    setConfig(known.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const saving = useSaving(source, show);

  useEffect(() => {
    let alive = true;
    let stop = () => {};
    void (async () => {
      // The registries also feed the curation gate (diagnostic/hidden = noise). Ask for it all at once.
      const [saved, areas, registry] = await Promise.all([loadDashboard(source), resolveAreas(source), resolveRegistryMeta(source)]);
      await breath();
      if (!alive) return;
      made.current = () => generateDefault(source.getStates(), areas, registry);
      const first = own(saved.config);
      await prepareHome(source, first.rooms).catch(() => {}); // the page makes it again, and says what is wrong
      if (!alive) return;
      saving.start(saved);
      known.current = first;
      setConfig(first);
      stop = watchDashboard(source, saving.hear);
    })();
    return () => { alive = false; stop(); };
  }, [source]);

  useEffect(() => {
    if (!config) return;
    if (config === known.current) { saving.drawn(config); return; }
    known.current = config;
    saving.save(config);
  }, [config, saving.save, saving.drawn]);

  // A device or a room added in Home Assistant while the page is open.
  const keys = useEntityKeys();
  const registry = useSyncExternalStore(source.subscribe, () => source.registry);
  useEffect(() => {
    if (!known.current) return;
    let alive = true;
    void Promise.all([resolveAreas(source), resolveRegistryMeta(source)]).then(([areas, meta]) => {
      if (!alive) return;
      made.current = () => generateDefault(source.getStates(), areas, meta);
      const fresh = made.current();
      setConfig((c) => {
        const next = c && addNewRooms(c, fresh);
        if (next !== c && known.current === c) known.current = next; // no edit, so nothing to save
        return next;
      });
    });
    return () => { alive = false; };
  }, [keys, registry, source]);

  // Edit the CURRENT surface's blocks — a room, or an overridden category. A
  // category must be overridden (snapshotted) before it can be mutated.
  const mutateBlocks = (route: Route, fn: (blocks: Block[]) => Block[]) => {
    setConfig((c) => {
      if (!c) return c;
      if (route.kind === 'home') {
        const ov = c.overrides?.['home'];
        if (!ov) return c;
        return { ...c, overrides: { ...c.overrides, home: { blocks: fn(ov.blocks) } } };
      }
      if (route.kind === 'room') {
        return {
          ...c,
          rooms: c.rooms.map((r) => {
            if (r.id !== route.id) return r;
            const blocks = fn(r.blocks);
            const custom = r.custom || JSON.stringify(blocks) !== JSON.stringify(r.blocks);
            return { ...r, blocks, ...(custom ? { custom } : {}) };
          }),
        };
      }
      if (route.kind === 'category') {
        const key = `category:${route.id}`;
        const ov = c.overrides?.[key];
        if (!ov) return c;
        return { ...c, overrides: { ...c.overrides, [key]: { blocks: fn(ov.blocks) } } };
      }
      return c;
    });
  };

  // Everything in it works on the newest config by itself, so it is made again only for what is read from it.
  const value = useMemo<DashboardCtx>(() => ({
    config,
    ...nav.go,
    editing: later.current?.get().editing ?? false,
    setEditing,
    mutateBlocks,
    createOverride: (categoryId, blocks) =>
      setConfig((c) =>
        c
          ? {
              ...c,
              overrides: {
                ...(c.overrides ?? {}),
                // Fresh stable ids so the snapshot doesn't depend on the volatile
                // preset id scheme.
                [`category:${categoryId}`]: { blocks: blocks.map((b) => ({ ...b, id: uid() })) },
              },
            }
          : c,
      ),
    resetOverride: (categoryId) =>
      setConfig((c) => {
        if (!c?.overrides) return c;
        const next = { ...c.overrides };
        delete next[`category:${categoryId}`];
        return { ...c, overrides: next };
      }),
    createHomeOverride: (blocks) =>
      setConfig((c) =>
        c
          ? { ...c, overrides: { ...(c.overrides ?? {}), home: { blocks: blocks.map((b) => ({ ...b, id: uid() })) } } }
          : c,
      ),
    resetHomeOverride: () =>
      setConfig((c) => {
        if (!c?.overrides) return c;
        const next = { ...c.overrides };
        delete next['home'];
        return { ...c, overrides: next };
      }),
    patchRoom: (id, patch) =>
      setConfig((c) => {
        if (!c) return c;
        // The room for devices without a room is saved only once something in it is changed.
        const rooms = id === OTHER && !c.rooms.some((r) => r.id === OTHER) ? [...c.rooms, OTHER_ROOM] : c.rooms;
        return { ...c, rooms: rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) };
      }),
    patchHome: (patch) => setConfig((c) => (c ? { ...c, ...patch } : c)),
    moveRoom: (id, overId) =>
      setConfig((c) => {
        if (!c) return c;
        const from = c.rooms.findIndex((r) => r.id === id);
        const to = c.rooms.findIndex((r) => r.id === overId);
        return from < 0 || to < 0 ? c : { ...c, rooms: arrayMove(c.rooms, from, to) };
      }),
  }), [config, nav]); // eslint-disable-line react-hooks/exhaustive-deps
  const [store] = useState(() => holdable(value));
  later.current = store;
  const given = useRef(value);
  useLayoutEffect(() => {
    if (given.current === value) return;
    given.current = value;
    store.set({ ...value, editing: store.get().editing });
  }, [store, value]);

  return (
    <PlaceCtx.Provider value={nav}>
      <Ctx.Provider value={store}>
        <ConnectionBanner unsaved={saving.waiting} />
        {children}
      </Ctx.Provider>
    </PlaceCtx.Provider>
  );
}
