import { Suspense, useCallback, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { CameraStrip, CameraWall } from '../camera';
import { useDashboard } from '../dashboard/store';
import { useKioskOptional } from '../dashboard/kioskMode';
import { useEditableSurface } from '../dashboard/useEditableSurface';
import { Near } from '../components/Near';
import { lazyPart } from '../lazyPart';
import { usePageTabs } from '../dashboard/pageTabs';
import type { Block } from '../dashboard/types';
import { Header } from './Header';
import { HomeActionsProvider, type HomeActions } from './homeContext';
import { HomeRooms, HouseStrip } from './HomeRooms';
import { LineMenu, type MenuAt } from './LineMenu';
import { LowBattery } from './LowBattery';
import { SideScroll } from './SideScroll';
import { type HomeModel, type HomeRoom, type Line, type LineKind } from './model';
import { useHomeModel } from './useHomeModel';
import './home.css';

const HomeGraphs = lazyPart(() => import('../graphs/HomeGraphs'), 'HomeGraphs');
const EditHome = lazyPart(() => import('./EditHome'), 'EditHome');
const CardsEditor = lazyPart(() => import('./CardsEditor'), 'CardsEditor');
const Cards = lazyPart(() => import('./CardsEditor'), 'Cards');

const CUSTOM = new Set(['lights', 'climate', 'media', 'security']); // those with an editable version

/** What each tab shows from the whole-home card. */
const HOUSE: Record<string, LineKind[]> = { climate: ['climate'], security: ['alarm', 'lock'] };

const FLOOR_KEY = 'simui:floor';
const savedFloor = () => { try { return localStorage.getItem(FLOOR_KEY); } catch { return null; } };

/** `navigate`-style id for the sheet: one entity, or a set we grouped ourselves. */
export const sheetId = (l: Line) => (l.ids.length === 1 ? l.ids[0] : `set:${l.name}|${l.ids.join(',')}`);

/** The old Home saved its page launcher as a card; the tabs replaced it. */
const isLauncher = (b: Block) => b.entityIds.length > 0 && b.entityIds.every((id) => !id.includes('.'));

export function HomePage({ tab, onCustomise }: { tab: string | null; onCustomise: (id: string) => void }) {
  const model = useHomeModel();
  if (!model) return <div className="simui-msg is-wait">Loading your home…</div>;
  return <Page model={model} tab={tab} onCustomise={onCustomise} />;
}

function Page({ model, tab, onCustomise }: { model: HomeModel; tab: string | null; onCustomise: (id: string) => void }) {
  const { config, openRoom, openCategory, goHome, openSheet, patchRoom } = useDashboard();
  const { enabled: kiosk } = useKioskOptional();
  const [arranging, setArranging] = useState(false);
  const [floor, setFloor] = useState<string | null>(savedFloor);
  const [menu, setMenu] = useState<MenuAt | null>(null);

  const override = config?.overrides?.home?.blocks;
  const cards = useEditableSurface({ surface: { kind: 'home' }, surfaceBlocks: [], override: override?.filter((b) => !isLauncher(b)) });

  const aside = useMemo(() => model.floors.flatMap((f) => f.rooms).find((r) => r.aside), [model]);
  const house = useMemo(() => (tab ? model.house.filter((l) => HOUSE[tab]?.includes(l.kind)) : model.house), [model, tab]);
  const { tabs, more } = usePageTabs(model, tab ?? 'home', [
    { label: 'Arrange Home', onClick: () => { goHome(); setArranging(true); } },
    ...(!tab ? [{ label: override?.length ? 'Edit your cards' : 'Add your own cards', onClick: cards.onEditToggle }]
      : CUSTOM.has(tab) ? [{ label: 'Customise this page', onClick: () => onCustomise(tab) }] : []),
  ]);

  const onMenu = useCallback((x: number, y: number, line: Line, room: HomeRoom | null = null) => setMenu({ x, y, line, room }), []);
  const actions = useMemo<HomeActions>(() => ({
    open: (l) => openSheet(sheetId(l)),
    menu: (x, y, l) => onMenu(x, y, l),
    goPower: () => openCategory('power'),
  }), [onMenu]); // eslint-disable-line react-hooks/exhaustive-deps

  const floors = model.floors.filter((f) => f.name && f.rooms.some((r) => !r.hidden && r.lines.length));
  const only = floors.some((f) => f.id === floor) ? floor : null;
  const pickFloor = (id: string | null) => {
    setFloor(id);
    try { if (id) localStorage.setItem(FLOOR_KEY, id); else localStorage.removeItem(FLOOR_KEY); } catch { /* this visit only */ }
  };

  const cameras = useMemo(() => {
    const rooms = only && new Set(model.floors.find((f) => f.id === only)?.rooms.map((r) => r.id));
    return rooms ? model.cameras.filter((c) => c.roomId && rooms.has(c.roomId)) : model.cameras;
  }, [model, only]);

  const where = config?.homeCameras ?? 'row';
  // Each camera shows once: in the row, or in its room's card.
  const shown = useMemo<HomeModel>(() => (where === 'rooms' ? model : {
    ...model, floors: model.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => (r.cameras.length ? { ...r, cameras: [] } : r)) })),
  }), [model, where]);
  const onCameraMenu = (x: number, y: number, id: string) => {
    const room = model.floors.flatMap((f) => f.rooms).find((r) => r.lines.some((l) => l.key === id));
    const line = room?.lines.find((l) => l.key === id);
    if (line) onMenu(x, y, line, room);
  };

  if (cards.active) return <Suspense fallback={null}><CardsEditor cards={cards} /></Suspense>;
  if (arranging && !tab && !kiosk) {
    return (
      <div className="sh"><div className="sh-in">
        <Suspense fallback={null}><EditHome model={model} onDone={() => setArranging(false)} /></Suspense>
      </div></div>
    );
  }

  return (
    <div className="sh">
      <div className="sh-in">
        <HomeActionsProvider value={actions}>
          <Header
            model={model}
            tabs={tabs}
            tab={tab ?? 'home'}
            more={more}
            onTab={(id) => { if (id === 'home') goHome(); else openCategory(id); }}
          />
          {floors.length > 1 && (
            <SideScroll at={only ?? ''} className="sh-floorpick" role="group" aria-label="Floor">
              <button type="button" aria-pressed={!only} onClick={() => pickFloor(null)}>All floors</button>
              {floors.map((f) => <button key={f.id} type="button" aria-pressed={only === f.id} onClick={() => pickFloor(f.id)}>{f.name}</button>)}
            </SideScroll>
          )}
          {house.length > 0 && <HouseStrip key={tab ?? 'home'} lines={house} tab={tab} />}
          {!tab && where === 'row' && <CameraStrip cameras={cameras} onOpen={openSheet} onAll={() => openCategory('security')} onMenu={onCameraMenu} />}
          {tab === 'security' && <CameraWall cameras={cameras} onOpen={openSheet} onMenu={onCameraMenu} />}
          <HomeRooms model={shown} tab={tab} only={only} quiet={house.length > 0 || (tab === 'security' && cameras.length > 0)} onOpen={openRoom} onMenu={onMenu} />
          {(tab === 'climate' || tab === 'security') && (
            <Near key={`${tab}-graph`} height={300}><Suspense fallback={null}><HomeGraphs model={model} tab={tab} only={only} /></Suspense></Near>
          )}
          {!tab && !only && !kiosk && aside && (
            <button type="button" className="sh-aside" onClick={() => openRoom(aside.id)}>
              {aside.lines.length === 1 ? 'One device is' : `${aside.lines.length} devices are`} not in a room<ChevronRight size={15} aria-hidden />
            </button>
          )}
          {!tab && !only && model.watch.batteries.length > 0 && <LowBattery ids={model.watch.batteries} onOpen={openSheet} />}
          {!tab && cards.blocks.length > 0 && (
            <section className="sh-cards">
              <h2 className="sh-floor-name">Your cards</h2>
              <Suspense fallback={null}><Cards blocks={cards.blocks} /></Suspense>
            </section>
          )}
        </HomeActionsProvider>
      </div>
      {menu && (
        <LineMenu
          at={menu}
          onClose={() => setMenu(null)}
          onDetails={(l) => openSheet(sheetId(l))}
          onHide={menu.room && !kiosk
            ? (hide) => patchRoom(menu.room!.id, { hiddenLines: [...menu.room!.hiddenLines.filter((k) => k !== menu.line.key), ...(hide ? [menu.line.key] : [])] })
            : undefined}
        />
      )}
    </div>
  );
}
