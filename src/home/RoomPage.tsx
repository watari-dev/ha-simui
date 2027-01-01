import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAggregate, useEntity, useHassSource } from '../hass/context';
import { RoomCameras } from '../camera';
import { usePageTabs } from '../dashboard/pageTabs';
import { useDashboard } from '../dashboard/store';
import type { Room } from '../dashboard/types';
import { useEditor } from '../editor/store';
import { formatNumber, friendly, prettyState, relativeTime, stuck } from '../util';
import { Header } from './Header';
import { HomeActionsProvider } from './homeContext';
import { Turn } from '../components/Turn';
import { useLineActions } from './HomePage';
import { Empty, useColumns } from './HomeRooms';
import { OTHER, watched, type HomeModel, type HomeRoom, type Line, type LineKind } from './model';
import { capital, withoutRoom } from './names';
import { lightsOf, roomSay } from './now';
import { LineRow } from './rows';
import { isBlank, markOf } from './status';
import { AllOff } from './useAllOff';
import { useHomeModel } from './useHomeModel';
import './home.css';

/** Always in this order, in every room, so a thing is where it was in the last one. */
const SECTIONS: [string, LineKind[]][] = [
  ['Lights', ['light']],
  ['Climate', ['climate', 'air', 'fan']],
  ['Blinds', ['cover']],
  ['Doors', ['lock', 'garage', 'contact']],
  ['Media', ['media']],
  ['Switches', ['switch', 'valve', 'robot']],
];

/** Everything in one room, in the same lines as everywhere. */
export function RoomPage({ room }: { room: Room }) {
  const model = useHomeModel();
  const r = model?.floors.flatMap((f) => f.rooms).find((x) => x.id === room.id);
  if (!model) return <div className="simui-msg is-wait">Loading your home…</div>;
  return <Page model={model} room={r ?? { id: room.id, name: room.label || room.name, floorId: null, lines: [], temperatures: [], sensors: [], hidden: false, hiddenLines: [], cameras: [] }} />;
}

function Page({ model, room: r }: { model: HomeModel; room: HomeRoom }) {
  const { openSheet, setEditing } = useDashboard();
  const editor = useEditor();
  const { actions, onMenu, menu } = useLineActions(model, r);
  const { tabs, more } = usePageTabs(model, null, r.id === OTHER ? [] : [{ label: 'Arrange this room', onClick: () => { setEditing(true); editor.enter(); } }]);
  const [ref, count] = useColumns(340);
  const [all, setAll] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const shown = useMemo(() => r.lines.filter((l) => showHidden || !r.hiddenLines.includes(l.key)), [r, showHidden]);
  const cameras = r.cameras.filter((c) => !c.second && (showHidden || !r.hiddenLines.includes(c.id)));
  const off = r.lines.filter((l) => r.hiddenLines.includes(l.key)).length;
  // Hubs, bridges and the sockets behind them: one line at the end, except where they are all there is.
  const wires = useMemo(() => (shown.every((l) => l.quiet) ? [] : shown.filter((l) => l.quiet && l.kind === 'switch')), [shown]);
  // An alarm box and a bridge have switches too, and those are no sockets.
  const source = useHassSource();
  const sockets = wires.every((l) => l.ids.every((id) => /outlet|socket|plug|gpo|power ?point/i.test(`${id} ${source.getStates()[id]?.attributes.device_class ?? ''}`)));
  const ids = useMemo(() => [...r.lines.flatMap(watched), ...r.temperatures], [r]);
  const say = useAggregate((s) => roomSay(r, s), ids);
  const lights = useMemo(() => lightsOf(r), [r]);

  // Heights by what a section holds, never by what is on: nothing moves while you look at it.
  const parts: { h: number; node: ReactNode }[] = [];
  if (cameras.length) {
    parts.push({ h: 40 + cameras.length * 250, node: (
      <section key="cameras" className="sh-room">
        <h2><b>{cameras.length > 1 ? 'Cameras' : 'Camera'}</b></h2>
        <div className="sh-card">
          <RoomCameras cameras={cameras} all onOpen={openSheet} onMenu={(x, y, id) => onMenu(x, y, r.lines.find((l) => l.key === id)!, r)} />
        </div>
      </section>
    ) });
  }
  for (const [title, kinds] of SECTIONS) {
    const lines = shown.filter((l) => kinds.includes(l.kind) && !wires.includes(l));
    if (title === 'Climate' && r.vent) lines.unshift(r.vent);
    if (lines.length) parts.push({ h: 54 + lines.length * 58, node: <Section key={title} title={title} lines={lines} /> });
  }
  if (r.sensors.length || wires.length) {
    const some = all ? [...r.sensors, ...(r.spare ?? [])] : r.sensors.slice(0, 4);
    const left = r.sensors.length + (r.spare?.length ?? 0) - some.length;
    const words = [left > 0 ? `${left} more reading${left === 1 ? '' : 's'}` : '', wires.length ? `${wires.length} ${sockets ? 'socket' : 'more switch'}${wires.length === 1 ? '' : sockets ? 's' : 'es'}` : ''].filter(Boolean).join(', ');
    parts.push({ h: 54 + some.length * 44 + (all ? wires.length * 58 : 0), node: (
      <section key="readings" className="sh-room">
        <h2><b>{r.sensors.length ? 'Readings' : sockets ? 'Sockets' : 'More switches'}</b></h2>
        <div className="sh-card">
          {some.map((id) => <Reading key={id} id={id} room={r.name} onOpen={() => openSheet(id)} />)}
          {all && wires.map((l) => <LineRow key={l.key} line={l} />)}
          {(words || all) && <button type="button" className="sh-quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : words}</button>}
        </div>
      </section>
    ) });
  }

  return (
    <div className="sh">
      <div className="sh-in">
        <HomeActionsProvider value={actions}>
          <Header model={model} title={r.name} say={say} back tabs={tabs} tab={null} more={more} action={lights.length > 0 && <AllOff lines={lights} label="Lights off" />} />
          <div ref={ref} className="sh-cols">
            {count > 0 && stack(parts.map((p) => ({ h: p.h, node: <Turn key={(p.node as ReactElement).key} height={p.h}>{p.node}</Turn> })), Math.min(count, 3, Math.max(1, parts.length))).map((col, i) => <div key={i} className="sh-col">{col}</div>)}
          </div>
          {off > 0 && <button type="button" className="sh-quiet" aria-expanded={showHidden} onClick={() => setShowHidden(!showHidden)}>{showHidden ? 'Hide them again' : `${off} hidden`}</button>}
          {!parts.length && !off && <Empty>Nothing in {r.name} yet.</Empty>}
        </HomeActionsProvider>
      </div>
      {menu}
    </div>
  );
}

/** Each part goes to the shortest column, in order. */
function stack(parts: { h: number; node: ReactNode }[], count: number): ReactNode[][] {
  const cols = Array.from({ length: count }, () => ({ h: 0, nodes: [] as ReactNode[] }));
  for (const p of parts) {
    const c = cols.reduce((a, b) => (b.h < a.h - 8 ? b : a));
    c.nodes.push(p.node);
    c.h += p.h;
  }
  return cols.map((c) => c.nodes);
}

/** Working things first, offline ones after them. */
function Section({ title, lines }: { title: string; lines: Line[] }) {
  const ids = useMemo(() => lines.flatMap(watched), [lines]);
  const marks = useAggregate((s) => lines.map((l) => markOf(l, s)).join(''), ids);
  const sorted = [...lines.filter((_, i) => marks[i] !== 'o'), ...lines.filter((_, i) => marks[i] === 'o')];
  return (
    <section className="sh-room">
      <h2><b>{title}</b></h2>
      <div className="sh-card">{sorted.map((l) => <LineRow key={l.key} line={l} />)}</div>
    </section>
  );
}

function Reading({ id, room, onOpen }: { id: string; room: string; onOpen: () => void }) {
  const e = useEntity(id);
  if (!e) return null;
  const n = Number(e.state);
  const unit = String(e.attributes.unit_of_measurement ?? '');
  return (
    <button type="button" className="sh-reading" onClick={onOpen} title={relativeTime(e.last_changed)}>
      <span>{capital(withoutRoom(friendly(e), room) || friendly(e))}</span>
      <b>{isBlank(e) ? <small>{e.state === 'unknown' ? 'No report yet' : 'Offline'}</small> : stuck(e) ? <small>Check the sensor</small> : Number.isFinite(n) ? formatNumber(n) : prettyState(e.state)}{!stuck(e) && !isBlank(e) && <small>{unit.startsWith('°') || unit === '%' ? unit : ` ${unit}`}</small>}</b>
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}
