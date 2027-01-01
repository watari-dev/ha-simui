import { Suspense, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { CameraStrip, CameraWall } from '../camera';
import { useDashboard, useIsOpen } from '../dashboard/store';
import { ARRANGE } from '../dashboard/navigation';
import { useKioskOptional } from '../dashboard/kioskMode';
import { useEditableSurface } from '../dashboard/useEditableSurface';
import { Near } from '../components/Near';
import { lazyPart } from '../lazyPart';
import { pageName, usePageTabs } from '../dashboard/pageTabs';
import type { Block } from '../dashboard/types';
import { useAggregate, useHassSource } from '../hass/context';
import { OwnPage } from '../dashboard/OwnPage';
import { useFrame } from './frameContext';
import { Board } from './board/Board';
import { Header } from './Header';
import { HomeActionsProvider, sheetId, type HomeActions } from './homeContext';
import { Empty, HomeRooms, HouseStrip, useColumns } from './HomeRooms';
import { LineMenu, type MenuAt } from './LineMenu';
import { LowBattery } from './LowBattery';
import { folded, isSmall, lightsOf, tabSay } from './now';
import { RoomTiles } from './RoomTiles';
import { SafetyRows } from './safety';
import { SecurityDoors } from './SecurityDoors';
import { SideScroll } from './SideScroll';
import { OTHER, watched, type HomeModel, type HomeRoom, type Line, type LineKind } from './model';
import { AllOff } from './useAllOff';
import { useHomeModel } from './useHomeModel';
import { Wall } from './Wall';
import './home.css';

const HomeGraphs = lazyPart(() => import('../graphs/HomeGraphs'), 'HomeGraphs');
const EditHome = lazyPart(() => import('./EditHome'), 'EditHome');
const CardsEditor = lazyPart(() => import('./CardsEditor'), 'CardsEditor');
const Cards = lazyPart(() => import('./CardsEditor'), 'Cards');

const CUSTOM = new Set(['lights', 'climate', 'media', 'security']); // those with an editable version

/** What each tab shows from the whole-home card. */
const HOUSE: Record<string, LineKind[]> = { climate: ['climate'], security: ['alarm'] };

/** The old Home saved its page launcher as a card; the tabs replaced it. */
const isLauncher = (b: Block) => b.entityIds.length > 0 && b.entityIds.every((id) => !id.includes('.') || id.startsWith('category.'));

/** Home (`tab` is null), or one kind of device in every room. */
export function HomePage({ tab, onCustomise }: { tab: string | null; onCustomise: (id: string) => void }) {
  const model = useHomeModel();
  if (!model) return <div className="simui-msg is-wait">Loading your home…</div>;
  return tab ? <TabPage key={tab} model={model} tab={tab} onCustomise={onCustomise} /> : <Home model={model} />;
}

/** What the lines on a page do, and the menu a right-click or a hold opens. `of`: the one room this page is about. */
export function useLineActions(model: HomeModel, of: HomeRoom | null = null) {
  const { openCategory, openSheet, patchRoom } = useDashboard();
  const { enabled: kiosk } = useKioskOptional();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const onMenu = useCallback((x: number, y: number, line: Line, room: HomeRoom | null = null) => setMenu({ x, y, line, room }), []);
  /** The room a line belongs to, for "Hide from Home". */
  const roomOf = (l: Line) => model.floors.flatMap((f) => f.rooms).find((r) => r.lines.some((x) => x.key === l.key)) ?? null;
  const actions = useMemo<HomeActions>(() => ({
    open: (l) => openSheet(sheetId(l)),
    menu: (x, y, l) => onMenu(x, y, l, of ?? roomOf(l)),
    goPower: () => openCategory('power'),
  }), [onMenu, model, of]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = menu && (
    <LineMenu
      at={menu}
      onClose={() => setMenu(null)}
      onDetails={(l) => openSheet(sheetId(l))}
      onHide={menu.room && !kiosk && menu.room.id !== OTHER && menu.room.lines.some((l) => l.key === menu.line.key && !l.quiet)
        ? (hide) => patchRoom(menu.room!.id, { hiddenLines: [...menu.room!.hiddenLines.filter((k) => k !== menu.line.key), ...(hide ? [menu.line.key] : [])] })
        : undefined}
    />
  );
  return { actions, onMenu, menu: drawn };
}

function Home({ model }: { model: HomeModel }) {
  const { config, openRoom, openCategory, openSheet, closeSheet } = useDashboard();
  const { enabled: kiosk } = useKioskOptional();
  const frame = useFrame();
  const arranging = useIsOpen(ARRANGE) && !kiosk;
  // Arranging starts at its top. Done goes back to where Home was: the browser does that by itself.
  useLayoutEffect(() => { if (arranging) window.scrollTo?.(0, 0); }, [arranging]);
  const small = useMemo(() => isSmall(model), [model]);
  const { actions, onMenu, menu } = useLineActions(model);
  const [ref, columns] = useColumns(340);

  const override = config?.overrides?.home?.blocks;
  const cards = useEditableSurface({ surface: { kind: 'home' }, surfaceBlocks: [], override: override?.filter((b) => !isLauncher(b)) });
  const { tabs, more } = usePageTabs(model, 'home', [
    { label: 'Arrange Home', onClick: () => openSheet(ARRANGE) },
    { label: override?.length ? 'Edit your cards' : 'Add your own cards', onClick: cards.onEditToggle },
  ]);
  const aside = useMemo(() => model.floors.flatMap((f) => f.rooms).find((r) => r.aside && !r.hidden), [model]);

  if (cards.active) return <Suspense fallback={null}><CardsEditor cards={cards} /></Suspense>;
  if (arranging) {
    return (
      <div className="sh"><div className="sh-in">
        <Suspense fallback={null}><EditHome model={model} onDone={closeSheet} /></Suspense>
      </div></div>
    );
  }
  const own = cards.blocks.length > 0 && (
    <section className="sh-cards">
      <h2 className="sh-floor-name">Your cards</h2>
      <Suspense fallback={null}><Cards blocks={cards.blocks} /></Suspense>
      {!kiosk && cards.onReset && <OwnPage blocks={cards.blocks} cards onReset={cards.onReset} />}
    </section>
  );
  if (kiosk && !small) {
    return <div className="sh"><HomeActionsProvider value={actions}><Wall model={model} tabs={tabs}>{own}</Wall></HomeActionsProvider>{menu}</div>;
  }

  return (
    <div className="sh">
      <div className={`sh-in${small ? '' : ' is-glance'}`}>
        <HomeActionsProvider value={actions}>
          <Header model={model} tabs={tabs} tab="home" more={more} />
          <div ref={ref} className="sh-body">
            {small ? (
              <WholeHome model={model} where={config?.homeCameras ?? 'row'} onMenu={onMenu} onRoom={openRoom} onSheet={openSheet} onSecurity={() => openCategory('security')} />
            ) : columns > 0 && (
              <Board model={model} narrow={columns < 2}>
                {!frame.list && <RoomTiles model={model} onOpen={openRoom} />}
              </Board>
            )}
            {/* Two columns and no list: the rooms go under them. */}
            {!small && !frame.list && columns >= 2 && <RoomTiles model={model} onOpen={openRoom} />}
          </div>
          {!frame.list && !kiosk && aside && (
            <button type="button" className="sh-aside" onClick={() => openRoom(aside.id)}>
              {aside.lines.length === 1 ? 'One device is' : `${aside.lines.length} devices are`} not in a room<ChevronRight size={15} aria-hidden />
            </button>
          )}
          {small && model.watch.batteries.length > 0 && <LowBattery ids={model.watch.batteries} onOpen={openSheet} />}
          {own}
        </HomeActionsProvider>
      </div>
      {menu}
    </div>
  );
}

/** A small home: every device, in its room. */
function WholeHome({ model, where, onMenu, onRoom, onSheet, onSecurity }: {
  model: HomeModel; where: string; onMenu: (x: number, y: number, line: Line, room?: HomeRoom | null) => void;
  onRoom: (id: string) => void; onSheet: (id: string) => void; onSecurity: () => void;
}) {
  // Each camera shows once: in the row, or in its room's card.
  const shown = useMemo<HomeModel>(() => (where === 'rooms' ? model : {
    ...model, floors: model.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => (r.cameras.length ? { ...r, cameras: [] } : r)) })),
  }), [model, where]);
  return (
    <>
      {model.house.length > 0 && <HouseStrip lines={model.house} tab={null} />}
      {where === 'row' && <CameraStrip cameras={model.cameras} onOpen={onSheet} onAll={onSecurity} onMenu={cameraMenu(model, onMenu)} />}
      <HomeRooms model={shown} tab={null} only={null} quiet={model.house.length > 0} onOpen={onRoom} onMenu={onMenu} />
    </>
  );
}

const cameraMenu = (model: HomeModel, onMenu: (x: number, y: number, line: Line, room?: HomeRoom | null) => void) => (x: number, y: number, id: string) => {
  const room = model.floors.flatMap((f) => f.rooms).find((r) => r.lines.some((l) => l.key === id));
  const line = room?.lines.find((l) => l.key === id);
  if (line) onMenu(x, y, line, room);
};

/** One kind of device, in every room: the same rooms in the same order as in the list. */
function TabPage({ model, tab, onCustomise }: { model: HomeModel; tab: string; onCustomise: (id: string) => void }) {
  const { openRoom, openSheet } = useDashboard();
  const source = useHassSource();
  const [floor, setFloor] = useState<string | null>(null); // for this visit only: a filter somebody forgot hides half the home
  const { actions, onMenu, menu } = useLineActions(model);
  const { tabs, more } = usePageTabs(model, tab, CUSTOM.has(tab) ? [{ label: 'Customise this page', onClick: () => onCustomise(tab) }] : []);
  const house = useMemo(() => model.house.filter((l) => HOUSE[tab]?.includes(l.kind)), [model, tab]);

  const floors = model.floors.filter((f) => f.name && f.rooms.some((r) => r.lines.length));
  const only = floors.some((f) => f.id === floor) ? floor : null;
  // The sentence and "All off" are about what is on the page: one floor, when one is chosen.
  const part = useMemo<HomeModel>(() => (only ? { ...model, house: [], floors: model.floors.filter((f) => f.id === only) } : model), [model, only]);
  const say = useAggregate((s) => tabSay(tab, part, s), useMemo(() => [...part.house, ...part.floors.flatMap((f) => [...f.climate, ...f.rooms.flatMap((r) => r.lines)])].flatMap(watched).concat(tab === 'security' ? [...part.watch.smoke, ...part.watch.heard, ...part.watch.alarms, ...part.watch.water] : []), [part, tab]));
  // What the page is not about waits at its end.
  const [every, setEvery] = useState(false);
  const away = useMemo(() => model.floors.filter((f) => !only || f.id === only).flatMap((f) => f.rooms).filter((r) => !r.aside).flatMap((r) => r.lines.filter((l) => folded(tab, l))).length, [model, tab, only]);
  const near = useMemo<HomeModel>(() => (!away || every ? model : { ...model, floors: model.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => (r.lines.some((l) => folded(tab, l)) ? { ...r, lines: r.lines.filter((l) => !folded(tab, l)) } : r)) })) }), [model, tab, away, every]);
  const lights = useMemo(() => (tab === 'lights' ? part.floors.flatMap((f) => f.rooms).filter((r) => !r.aside).flatMap(lightsOf) : []), [part, tab]);
  const cameras = useMemo(() => {
    const rooms = only && new Set(model.floors.find((f) => f.id === only)?.rooms.map((r) => r.id));
    return rooms ? model.cameras.filter((c) => c.roomId && rooms.has(c.roomId)) : model.cameras;
  }, [model, only]);
  const nothing = tab === 'security' && !house.length && !cameras.length && !part.watch.smoke.length && !part.watch.heard.length && !part.watch.water.length
    && !part.floors.some((f) => f.rooms.some((r) => r.lines.some((l) => l.kind === 'lock' || l.kind === 'garage' || l.kind === 'contact')));

  return (
    <div className="sh">
      <div className="sh-in">
        <HomeActionsProvider value={actions}>
          <Header model={model} title={pageName(tab)} say={say} tabs={tabs} tab={tab} more={more} action={lights.length > 0 && <AllOff lines={lights} />} />
          {floors.length > 1 && !isSmall(model) && (
            <SideScroll at={only ?? ''} className="sh-floorpick" role="group" aria-label="Floor">
              <button type="button" aria-pressed={!only} onClick={() => setFloor(null)}>All floors</button>
              {floors.map((f) => <button key={f.id} type="button" aria-pressed={only === f.id} onClick={() => setFloor(f.id)}>{f.name}</button>)}
            </SideScroll>
          )}
          {tab === 'security' && !only ? <HouseStrip lines={house} tab={tab}><SafetyRows model={model} states={source.getStates} /></HouseStrip>
            : house.length > 0 && <HouseStrip lines={house} tab={tab} />}
          {tab === 'security' && <SecurityDoors model={part} />}
          {nothing && <Empty>No locks, alarm, door sensors or cameras yet. Add one in Home Assistant and it shows here.</Empty>}
          {tab === 'security' && <CameraWall cameras={cameras} onOpen={openSheet} onMenu={cameraMenu(model, onMenu)} />}
          {tab !== 'security' && <HomeRooms model={near} tab={tab} only={only} quiet={house.length > 0} onOpen={openRoom} onMenu={onMenu} />}
          {away > 0 && (
            <button type="button" className="sh-quiet sh-fold" aria-expanded={every} onClick={() => setEvery(!every)}>
              {every ? 'Show fewer' : tab === 'climate' ? `${away} exhaust fan${away === 1 ? '' : 's'}` : `${away} more: sockets, hubs and other wiring`}
            </button>
          )}
          {(tab === 'climate' || tab === 'security') && (
            <Near key={`${tab}-graph`} height={300}><Suspense fallback={null}><HomeGraphs model={model} tab={tab} only={only} /></Suspense></Near>
          )}
        </HomeActionsProvider>
      </div>
      {menu}
    </div>
  );
}
