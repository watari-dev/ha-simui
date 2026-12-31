import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useAggregate, useEntity } from '../hass/context';
import { RoomCameras } from '../camera';
import { useKioskOptional } from '../dashboard/kioskMode';
import { useDashboard } from '../dashboard/store';
import type { Room } from '../dashboard/types';
import { useEditor } from '../editor/store';
import { formatNumber, friendly, prettyState, relativeTime } from '../util';
import { HomeActionsProvider, type HomeActions } from './homeContext';
import { Empty } from './HomeRooms';
import { sheetId } from './HomePage';
import { LineMenu, type MenuAt } from './LineMenu';
import { OTHER, type Line, type LineKind } from './model';
import { withoutRoom } from './names';
import { RoomTemp } from './RoomCard';
import { LineRow } from './rows';
import { isBlank, markOf } from './status';
import { useHomeModel } from './useHomeModel';
import './home.css';

const SECTIONS: [string, LineKind[]][] = [
  ['Lights', ['light']],
  ['Climate and blinds', ['climate', 'air', 'fan', 'cover']],
  ['Doors and windows', ['lock', 'garage', 'contact']],
  ['Media', ['media']],
  ['Switches', ['switch', 'valve', 'robot']],
];

/** Everything in one room, in the same lines as Home. */
export function RoomPage({ room }: { room: Room }) {
  const model = useHomeModel();
  const { goHome, openSheet, openCategory, setEditing, patchRoom } = useDashboard();
  const editor = useEditor();
  const { enabled: kiosk } = useKioskOptional();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [all, setAll] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const r = model?.floors.flatMap((f) => f.rooms).find((x) => x.id === room.id);
  const shown = r?.lines.filter((l) => showHidden || !r.hiddenLines.includes(l.key)) ?? [];
  const cameras = r?.cameras.filter((c) => showHidden || !r.hiddenLines.includes(c.id)) ?? [];
  const off = r ? r.lines.filter((l) => r.hiddenLines.includes(l.key)).length : 0;
  const actions = useMemo<HomeActions>(() => ({
    open: (l) => openSheet(sheetId(l)), menu: (x, y, line) => setMenu({ x, y, line, room: null }), goPower: () => openCategory('power'),
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="sh">
      <div className="sh-in">
        <header className="sh-roomtop">
          <button type="button" className="sh-rb" aria-label="Back to Home" onClick={goHome}><ChevronLeft size={20} /></button>
          <h1 className="sh-say">{r?.name ?? room.name}{r && <RoomTemp ids={r.temperatures} />}</h1>
          {!kiosk && room.id !== OTHER && <button type="button" className="sh-rb" aria-label="Edit this room" onClick={() => { setEditing(true); editor.enter(); }}><Pencil size={16} /></button>}
        </header>
        {r && (
          <HomeActionsProvider value={actions}>
            <div className="sh-roomcols">
              {cameras.length > 0 && (
                <section className="sh-room">
                  <h3><b>{cameras.length > 1 ? 'Cameras' : 'Camera'}</b></h3>
                  <div className="sh-card">
                    <RoomCameras cameras={cameras} all onOpen={openSheet} onMenu={(x, y, id) => setMenu({ x, y, line: r.lines.find((l) => l.key === id)!, room: null })} />
                  </div>
                </section>
              )}
              {SECTIONS.map(([title, kinds]) => {
                const lines = shown.filter((l) => kinds.includes(l.kind));
                return lines.length ? <Section key={title} title={title} lines={lines} /> : null;
              })}
              {r.sensors.length > 0 && (
                <section className="sh-room">
                  <h3><b>Readings</b></h3>
                  <div className="sh-card">
                    {(all ? r.sensors : r.sensors.slice(0, 8)).map((id) => <Reading key={id} id={id} room={r.name} onOpen={() => openSheet(id)} />)}
                    {!all && r.sensors.length > 8 && <button type="button" className="sh-quiet" onClick={() => setAll(true)}>{r.sensors.length - 8} more</button>}
                  </div>
                </section>
              )}
            </div>
            {off > 0 && <button type="button" className="sh-quiet" aria-expanded={showHidden} onClick={() => setShowHidden(!showHidden)}>{showHidden ? 'Hide them again' : `${off} hidden`}</button>}
            {!r.lines.length && !r.sensors.length && <Empty>Nothing in {r.name} yet.</Empty>}
          </HomeActionsProvider>
        )}
      </div>
      {menu && r && (
        <LineMenu
          at={{ ...menu, room: r }}
          onClose={() => setMenu(null)}
          onDetails={(l) => openSheet(sheetId(l))}
          onHide={kiosk || r.id === OTHER || menu.line.quiet ? undefined : (hide) => patchRoom(r.id, {
            hiddenLines: hide ? [...r.hiddenLines, menu.line.key] : r.hiddenLines.filter((k) => k !== menu.line.key),
          })}
        />
      )}
    </div>
  );
}

/** Working things first, offline ones after them. */
function Section({ title, lines }: { title: string; lines: Line[] }) {
  const ids = useMemo(() => lines.flatMap((l) => l.ids), [lines]);
  const marks = useAggregate((s) => lines.map((l) => markOf(l, s)).join(''), ids);
  const sorted = [...lines.filter((_, i) => marks[i] !== 'o'), ...lines.filter((_, i) => marks[i] === 'o')];
  return (
    <section className="sh-room">
      <h3><b>{title}</b></h3>
      <div className="sh-card">{sorted.map((l) => <LineRow key={l.key} line={l} />)}</div>
    </section>
  );
}

function Reading({ id, room, onOpen }: { id: string; room: string; onOpen: () => void }) {
  const e = useEntity(id);
  if (!e || isBlank(e)) return null;
  const n = Number(e.state);
  const unit = String(e.attributes.unit_of_measurement ?? '');
  return (
    <button type="button" className="sh-reading" onClick={onOpen} title={relativeTime(e.last_changed)}>
      <span>{withoutRoom(friendly(e), room) || friendly(e)}</span>
      <b>{Number.isFinite(n) ? formatNumber(n) : prettyState(e.state)}<small>{unit.startsWith('°') || unit === '%' ? unit : ` ${unit}`}</small></b>
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}
