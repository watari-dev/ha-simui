import { useCallback, useMemo, createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { arrayMove } from '../util';
import { useEntityKeys, useHassSource } from '../hass/context';
import type { Block, DashboardConfig, HomeCameras, Room } from './types';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { addNewRooms, generateDefault } from './generateDefault';
import { resolveAreas, resolveRegistryMeta } from './areas';
import { loadDashboard, watchDashboard } from './storage';
import { useSaving } from './useSaving';
import { uid } from '../util';
import { OTHER } from '../home/model';

/** Devices that Home Assistant has in no area. */
export const OTHER_ROOM: Room = { id: OTHER, name: 'Not in a room', areaId: null, blocks: [] };

// The navigation shell's three surfaces: the Home
// summary, a composed room, and a cross-room device category.
export type Route =
  | { kind: 'home' }
  | { kind: 'room'; id: string }
  | { kind: 'category'; id: string };

interface DashboardCtx {
  config: DashboardConfig | null;
  route: Route;
  goHome: () => void;
  openRoom: (id: string) => void;
  openCategory: (id: string) => void;
  /** Internal-route entry point used by tile/pill `navigate` actions ("room/<id>", "category/<id>", "home"). */
  navigate: (path: string) => void;
  editing: boolean;
  setEditing: (v: boolean) => void;
  /** Raw surface-block mutator — the editor store flushes dirtyBlocks through this. */
  mutateBlocks: (fn: (blocks: Block[]) => Block[]) => void;
  /** Snapshot a generated category surface into a persisted, editable override. */
  createOverride: (categoryId: string, blocks: Block[]) => void;
  /** Drop a category override → back to the live preset. */
  resetOverride: (categoryId: string) => void;
  /** Snapshot the generated Home summary into an editable override, and drop it. */
  createHomeOverride: (blocks: Block[]) => void;
  resetHomeOverride: () => void;
  /** Change a room's own settings (hidden, hidden lines, standard or edited page). */
  patchRoom: (id: string, patch: Partial<Omit<Room, 'id'>>) => void;
  /** Where Home shows cameras. */
  setHomeCameras: (where: HomeCameras) => void;
  /** Put one room where another one is. */
  moveRoom: (id: string, overId: string) => void;
  // Native detail Sheet (tap = more-info). One sheet host at the app root.
  sheetEntityId: string | null;
  openSheet: (entityId: string) => void;
  closeSheet: () => void;
}

const Ctx = createContext<DashboardCtx | null>(null);

export function useDashboard(): DashboardCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDashboard must be used inside <DashboardProvider>');
  return v;
}

/** Parse an internal `navigate` path into a Route. `category/lights`, `room/<id>`, `home`. */
function parseRoute(path: string): Route {
  const clean = path.replace(/^\/+/, '');
  const [kind, id] = clean.split('/');
  if (kind === 'category' && id) return { kind: 'category', id };
  if (kind === 'room' && id) return { kind: 'room', id };
  return { kind: 'home' };
}

/** Inverse of {@link parseRoute}: a Route → its url path (`category/lights`, `room/<id>`, ``). */
function routeToPath(r: Route): string {
  if (r.kind === 'category') return `category/${r.id}`;
  if (r.kind === 'room') return `room/${r.id}`;
  return '';
}

// ── URL persistence (hash routing) ───────────────────────────────────────────
// The route lives in the location HASH (e.g. `…/simui#/category/lights`). Hash
// routing is self-contained: it rides on whatever URL hosts simUI (the HA panel's
// `/simui`, or the dev server) WITHOUT fighting HA's own router, and Back + reload
// restore the view for free. The hash is the single source of truth — `goTo` writes
// it; a `hashchange` listener is the only thing that sets `route` state.
const readHashPath = (): string =>
  typeof location !== 'undefined' ? location.hash.replace(/^#\/?/, '') : '';
const writeHashPath = (path: string): void => {
  if (typeof location === 'undefined') return;
  const next = `#/${path}`;
  if (location.hash !== next && !(path === '' && (location.hash === '' || location.hash === '#'))) {
    location.hash = next;
  }
};

export function DashboardProvider({ children }: { children: ReactNode }) {
  const source = useHassSource();
  const [config, setConfig] = useState<DashboardConfig | null>(null);
  const [route, setRoute] = useState<Route>(() => parseRoute(readHashPath()));
  const [editing, setEditing] = useState(false);
  const [sheetEntityId, setSheetEntityId] = useState<string | null>(null);
  // The config as Home Assistant has it. Only something different from it is worth saving.
  const known = useRef<DashboardConfig | null>(null);
  /** The registries, once Home Assistant has sent them: what a new home is made of. */
  const made = useRef<() => DashboardConfig>(undefined);
  const show = useCallback((c: DashboardConfig | null) => {
    if (!made.current) return;
    const fresh = made.current();
    // A saved home keeps every edit and gains the rooms added in Home Assistant since.
    known.current = c ? addNewRooms(c, fresh) : fresh;
    setConfig(known.current);
  }, []);
  const saving = useSaving(source, show);

  useEffect(() => {
    let alive = true;
    let stop = () => {};
    void (async () => {
      // The registries also feed the curation gate (diagnostic/hidden = noise). Ask for it all at once.
      const [saved, areas, registry] = await Promise.all([loadDashboard(source), resolveAreas(source), resolveRegistryMeta(source)]);
      if (!alive) return;
      made.current = () => generateDefault(source.getStates(), areas, registry);
      saving.start(saved);
      show(saved.config);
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
  const mutateBlocks = (fn: (blocks: Block[]) => Block[]) => {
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

  // Back / forward / reload restore the view: a hashchange is the only EXTERNAL
  // route driver. Functional updater compares against the live route so an echo of
  // our own `goTo` (which already set state) is a no-op — no double render.
  useEffect(() => {
    const onHash = () => {
      const p = readHashPath();
      setRoute((prev) => (routeToPath(prev) === p ? prev : parseRoute(p)));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // These never change, so opening a sheet does not redraw the page under it.
  const nav = useMemo(() => {
    const goTo = (r: Route) => {
      setEditing(false);
      setRoute(r);
      writeHashPath(routeToPath(r)); // persist to the URL (fires hashchange → no-op echo)
      window.scrollTo?.(0, 0);
    };
    return {
      goHome: () => goTo({ kind: 'home' }),
      openRoom: (id: string) => goTo({ kind: 'room', id }),
      openCategory: (id: string) => goTo({ kind: 'category', id }),
      navigate: (path: string) => goTo(parseRoute(path)),
      openSheet: (entityId: string) => setSheetEntityId(entityId),
      closeSheet: () => setSheetEntityId(null),
    };
  }, []);

  const value: DashboardCtx = {
    config,
    route,
    ...nav,
    editing,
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
    setHomeCameras: (homeCameras) => setConfig((c) => (c ? { ...c, homeCameras } : c)),
    moveRoom: (id, overId) =>
      setConfig((c) => {
        if (!c) return c;
        const from = c.rooms.findIndex((r) => r.id === id);
        const to = c.rooms.findIndex((r) => r.id === overId);
        return from < 0 || to < 0 ? c : { ...c, rooms: arrayMove(c.rooms, from, to) };
      }),
    sheetEntityId,
  };

  return (
    <Ctx.Provider value={value}>
      <ConnectionBanner unsaved={saving.waiting} />
      {children}
    </Ctx.Provider>
  );
}
