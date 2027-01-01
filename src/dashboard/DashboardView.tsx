import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Minimize2 } from 'lucide-react';
import { OTHER_ROOM, useDashboard, useIsOpen, usePlaceNow, useRoute, useSheetId } from './store';
import { useKiosk } from './kioskMode';
import { ARRANGE, EDIT, pathOf, type Route } from './navigation';
import { usePages } from './pageTabs';
import { ReadyPages } from './ReadyPages';
import { roomsOf } from '../home/now';
import { Frame } from '../home/Frame';
import { HomePage } from '../home/HomePage';
import { Opening } from '../home/Opening';
import { RoomPage } from '../home/RoomPage';
import { TABS, type Line } from '../home/model';
import { parseSet } from '../home/SetSheet';
import { useTheme } from '../home/theme';
import { Sheet } from '../components/Sheet';
import { CameraSheet, warmCameras } from '../camera';
import { loneCamera } from '../camera/list';
import { useHomeModel } from '../home/useHomeModel';
import { useOverlayRoot } from '../components/OverlayRoot';
import { useEditor } from '../editor/store';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useScreenWakeLock } from '../hooks/useScreenWakeLock';
import { useEntity } from '../hass/context';
import { lazyPart } from '../lazyPart';
import { friendly } from '../util';
import { useAreas } from './areas';
import { capital, plainName, withoutRoom } from '../home/names';

const RoomView = lazyPart(() => import('./RoomView'), 'RoomView');
const CategoryView = lazyPart(() => import('./CategoryView'), 'CategoryView');
const DetailContent = lazyPart(() => import('./DetailContent'), 'DetailContent');
const WarmSheets = lazyPart(() => import('./WarmSheets'), 'WarmSheets');
const EditorOverlay = lazyPart(() => import('../editor/EditorOverlay'), 'EditorOverlay');
/** Home is up: fetch the rest while nobody waits, so the first sheet opens at once. */
const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 400));
export const warm = (then: () => void) => idle(() => {
  void DetailContent.warm().then(() => idle(then));
  idle(() => { void CategoryView.warm(); void RoomView.warm(); });
});

export function DashboardView() {
  const { config, openSheet, closeSheet } = useDashboard();
  const place = usePlaceNow();
  const editOpen = useIsOpen(EDIT);
  const arranging = useIsOpen(ARRANGE);
  const { enabled: kiosk, exit: exitKiosk } = useKiosk();
  const editor = useEditor();
  const { dark } = useTheme();
  // The category being turned into the user's own page (More → Customise this page).
  const [customising, setCustomising] = useState<string | null>(null);
  // Not `document.querySelector`: Home Assistant's shadow tree hides the mount from it.
  const root = useOverlayRoot()?.closest<HTMLElement>('.simui-root') ?? null;

  const [warming, setWarming] = useState(false);
  useEffect(() => { if (config) warm(() => setWarming(true)); }, [!!config]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep a docked wall tablet awake while in kiosk (no-op where unsupported).
  useScreenWakeLock(kiosk);

  // Chrome-off is driven by a `data-kiosk` attribute on the `.simui-root` mount
  // (created in panel.tsx / main-dev.tsx, both out of scope) — so we toggle it
  // from React rather than at mount time. Default it to "false" on cleanup so a
  // hot reload or unmount never leaves the surface stuck chrome-off.
  useEffect(() => {
    root?.setAttribute('data-kiosk', kiosk ? 'true' : 'false');
    return () => { root?.setAttribute('data-kiosk', 'false'); };
  }, [kiosk, root]);

  useLayoutEffect(() => {
    if (!root) return;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    // Home Assistant keeps the panel clear of the notch and paints that strip its own colour.
    const frame = root.closest('simui-panel')?.parentElement;
    if (frame) frame.style.backgroundColor = getComputedStyle(root).backgroundColor;
  }, [dark, root]);

  // Home Assistant also keeps the panel clear of the notch. We do that ourselves, and twice is a gap.
  useLayoutEffect(() => {
    const frame = root?.closest('simui-panel')?.parentElement;
    if (!frame) return;
    const was = [frame.style.paddingTop, frame.style.paddingBottom];
    [frame.style.paddingTop, frame.style.paddingBottom] = ['0', '0'];
    return () => { [frame.style.paddingTop, frame.style.paddingBottom] = was; };
  }, [root]);

  // A stable key per route so a surface that threw clears its error once you
  // navigate away (and so each surface gets its own boundary instance).
  const model = useHomeModel();
  const { top, rest } = usePages(model);
  // What somebody may open next: the tabs, then the rooms in the order of the list.
  const soon = useMemo<Route[]>(() => (!model ? [] : [
    { kind: 'home' },
    ...top.map((p): Route => ({ kind: 'category', id: p.id })),
    ...roomsOf(model).map((r): Route => ({ kind: 'room', id: r.id })),
    ...rest.map((p): Route => ({ kind: 'category', id: p.id })),
  ]), [model, top, rest]);
  const of = useMemo(() => ({}), [model, config]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = useCallback((r: Route) => <PageBody route={r} customising={customising} onCustomise={setCustomising} />, [customising]);

  const onLeave = useCallback(() => setCustomising(null), []);
  // Done, or back to the ready-made page: show what is saved, which may be nothing.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editor.active) { setCustomising(null); closeSheet(EDIT); }
    if (!wasEditing.current && editor.active) openSheet(EDIT);
    wasEditing.current = editor.active;
  }, [editor.active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back, while editing: the same as Done.
  const wasOpen = useRef(editOpen);
  useEffect(() => {
    if (wasOpen.current && !editOpen && editor.active) editor.exit();
    wasOpen.current = editOpen;
  }, [editOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <OnePage onLeave={onLeave}>
        <Opening model={model} route={place.route()}>
          <Frame plain={editor.active}>
            <ReadyPages soon={soon} of={of} alone={!model || editor.active || !!customising || arranging} render={page} />
          </Frame>
        </Opening>
      </OnePage>
      <OneSheet onClose={closeSheet} />
      {warming && <Suspense fallback={null}><WarmSheets /></Suspense>}
      {/* No editing in kiosk — the floating editor chrome stays unmounted. Outside
          kiosk it mounts once at the router level and self-gates on `editor.active`,
          driving every surface (home / room / category) from a single instance. */}
      {!kiosk && editor.active && <Suspense fallback={null}><EditorOverlay /></Suspense>}
      {/* The way out while a page loads or fails. A page that is up has its own, beside the tabs. */}
      {kiosk && (
        <button className="simui-kiosk-exit" onClick={exitKiosk} aria-label="Leave wall tablet mode">
          <Minimize2 size={18} />
        </button>
      )}
    </>
  );
}

/** A page that broke is forgotten when somebody goes to another one. */
function OnePage({ onLeave, children }: { onLeave: () => void; children: ReactNode }) {
  const at = pathOf(useRoute());
  useEffect(onLeave, [at, onLeave]);
  return <ErrorBoundary compact label="This view" resetKey={at}>{children}</ErrorBoundary>;
}

function OneSheet({ onClose }: { onClose: () => void }) {
  const id = useSheetId();
  return (
    <ErrorBoundary compact label="Detail" resetKey={id ?? ''}>
      <SheetHost entityId={id?.startsWith('simui:') ? null : id} onClose={onClose} />
    </ErrorBoundary>
  );
}

/** The page behind one address. */
function PageBody({ route, customising, onCustomise }: { route: Route; customising: string | null; onCustomise: (id: string) => void }) {
  const { config } = useDashboard();
  const editor = useEditor();
  if (!config) return <div className="simui-msg is-wait">Loading dashboard…</div>;
  if (route.kind === 'category') {
    const own = config.overrides?.[`category:${route.id}`] || customising === route.id;
    return TABS[route.id] && !own
      ? <HomePage tab={route.id} onCustomise={onCustomise} />
      : <CategoryView key={route.id} categoryId={route.id} startEditing={customising === route.id} />;
  }
  const model = useHomeModel();
  const room = route.kind === 'room' ? config.rooms.find((r) => r.id === route.id) ?? (route.id === OTHER_ROOM.id ? OTHER_ROOM : undefined) : undefined;
  // Made from names before Home Assistant told us the rooms, and nothing leads to it any more.
  const left = room && !room.areaId && room.id !== OTHER_ROOM.id && model && !model.floors.some((f) => f.rooms.some((r) => r.id === room.id));
  if (!room || left) return <HomePage tab={null} onCustomise={onCustomise} />; // Home, or a link to a room that is gone
  return room.custom || editor.active ? <RoomView key={room.id} room={room} /> : <RoomPage key={room.id} room={room} />;
}

/** The single native-Sheet host. Tap → more-info opens it. */
function SheetHost({ entityId, onClose }: { entityId: string | null; onClose: () => void }) {
  const { openSheet } = useDashboard();
  const home = useHomeModel();
  const cameras = home?.cameras;
  // The box on the wall has a name of its own, and hangs in some hallway. This is the whole home's.
  const unit = entityId ? home?.house.find((l) => l.zones && (l.ids[0] === entityId || l.zones.includes(entityId))) : undefined;
  const entity = useEntity(entityId ?? '');
  const areas = useAreas();
  const set = entityId ? parseSet(entityId) : null;
  // Sensors from all over the home are in no one room, and a room that was guessed from a name is no place to send anybody.
  const rooms = new Set((set?.ids ?? (entityId ? [entityId] : [])).map((id) => { const a = areas?.[id]; return a?.areaId.startsWith('heuristic:') ? undefined : a?.areaName; }).filter(Boolean));
  const room = rooms.size === 1 ? [...rooms][0] : undefined;
  const full = entityId ? set?.name ?? (entity ? friendly(entity) : entityId) : undefined;
  const short = full && room ? withoutRoom(full, room) || full : full;
  // The same name as on the line that opened it.
  const title = short && entity?.entity_id.startsWith('weather.') && !/weather|forecast/i.test(short) ? 'Weather' : short && entity ? (entityId!.startsWith('lock.') ? short.replace(/(?<=.)\s+lock$/i, '') : capital(plainName(short, entity.attributes.device_class))) : short;
  // By presence, not by state: the picture changes its token every few minutes.
  const there = entityId?.startsWith('camera.') && !!entity;
  const camera = useMemo(() => (there && entity ? cameras?.find((c) => c.id === entityId) ?? loneCamera(entity) : null), [cameras, entityId, there]); // eslint-disable-line react-hooks/exhaustive-deps
  const toLine = useCallback((l: Line) => openSheet(l.ids[0]), [openSheet]);
  useEffect(() => { if (cameras?.length) idle(warmCameras); }, [cameras]);

  if (camera) {
    return (
      <Sheet open className="is-camera" title={camera.name} onClose={onClose}>
        <CameraSheet cam={camera} cameras={cameras ?? []} onPick={openSheet} onLine={toLine} onClose={onClose} />
      </Sheet>
    );
  }
  return (
    <Sheet open={!!entityId} title={unit?.name ?? title} subtitle={unit ? 'Whole home' : room === title ? undefined : room} onClose={onClose}>
      {entityId && <Suspense fallback={null}><DetailContent entityId={entityId} /></Suspense>}
    </Sheet>
  );
}
