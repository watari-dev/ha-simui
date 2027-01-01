import { memo, useCallback, useMemo, useState } from 'react';
import { ChevronDown, Eye, EyeOff, GripVertical, Undo2 } from 'lucide-react';
import { Choice, Segment } from '../components/Controls';
import { useReorder, type Reorder } from '../editor/drag/useReorder';
import type { HomeCameras } from '../dashboard/types';
import { ArrangeLines, isArranged, useArranged } from './ArrangeLines';
import type { ArrangedRoom } from './arranged';
import { OTHER, type HomeFloor, type HomeModel, type HomeRoom } from './model';
import { NameField } from './NameField';
import { useScenes } from './GlanceScenes';
import { isSmall, mainCamera, pickScenes, SCENES_ON_HOME } from './now';
import { Toggle } from './Row';
import { useHassSource } from '../hass/context';
import { useArrange, type Arrange } from './useArrange';
import './arrange.css';

const CAMERAS: { value: HomeCameras; label: string }[] = [
  { value: 'row', label: 'In one row' }, { value: 'rooms', label: 'In their rooms' }, { value: 'off', label: 'Off' },
];

/** Choose what Home shows. Every change is saved at once and Undo takes it back. */
export function EditHome({ model, onDone }: { model: HomeModel; onDone: () => void }) {
  const arrange = useArrange();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setOpen((o) => (o === id ? null : id)), []);
  const all = useMemo(() => model.floors.flatMap((f) => f.rooms).filter((r) => r.lines.length || r.sensors.length), [model]);
  const hidden = all.filter((r) => r.hidden);
  return (
    <div className="sh-edit">
      <ArrangeTop title="Arrange Home" arrange={arrange} onDone={onDone} />
      <p className="sh-arrhint">Drag to change the order. The eye hides a room from Home. Open a room to do the same with its devices.</p>
      {!isSmall(model) ? <OnHome model={model} arrange={arrange} /> : model.cameras.length > 0 && (
        <div className="sh-arrcams">
          <b>Cameras</b>
          <Segment label="Cameras on Home" value={arrange.look.homeCameras ?? 'row'} options={CAMERAS} onPick={async (v) => { arrange.setLook({ homeCameras: v as HomeCameras }); return true; }} />
        </div>
      )}
      {model.floors.map((f) => <Floor key={f.id ?? 'none'} floor={f} arrange={arrange} open={open} onOpen={toggle} name={f.name ?? (model.floors.length > 1 ? 'Elsewhere' : null)} />)}
      {hidden.length > 0 && (
        <section>
          <h2 className="sh-floor-name">Hidden rooms</h2>
          <p className="sh-arrhint">Not on Home. Their devices still work, and still show under Lights, Climate and the rest.</p>
          <div className="sh-arrlist">
            {hidden.map((r) => <HiddenRoom key={r.id} room={r} saved={arrange.roomOf(r.id)} onShow={() => arrange.patch(r.id, { hidden: false })} />)}
          </div>
        </section>
      )}
    </div>
  );
}

const FEW = 6;

/** The camera and the scenes on Home, in a home with a list of rooms. */
function OnHome({ model, arrange }: { model: HomeModel; arrange: Arrange }) {
  const source = useHassSource();
  const scenes = useScenes();
  const cams = model.cameras.filter((c) => !c.hidden);
  const { homeCameras, homeCamera, homeScenes } = arrange.look;
  const seen = homeCameras !== 'off';
  const chosen = pickScenes(scenes, homeScenes).map((x) => x.id);
  // A home can have dozens of scenes and scripts. The rooms below are what most people came for.
  const [all, setAll] = useState(false);
  const [first] = useState(() => new Set([...chosen, ...scenes.map((x) => x.id).filter((id) => !chosen.includes(id))].slice(0, FEW)));
  const left = scenes.filter((x) => !first.has(x.id)).length;
  const flip = (id: string) => arrange.setLook({ homeScenes: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] });
  return (
    <>
      {cams.length > 0 && (
        <div className="sh-arrcams">
          <b>Camera on Home</b>
          {seen && cams.length > 1 && (
            <Choice label="Which camera" value={mainCamera(cams, homeCamera, source.getStates())?.id} options={cams.map((c) => ({ value: c.id, label: c.name }))} onPick={async (v) => { arrange.setLook({ homeCamera: v }); return true; }} />
          )}
          <Toggle on={seen} label="Show a camera on Home" onToggle={() => arrange.setLook({ homeCameras: seen ? 'off' : 'row' })} />
        </div>
      )}
      {scenes.length > 0 && (
        <div className="sh-arrcams">
          <b>Scenes on Home</b><span className="sh-arrnote">{chosen.length} of {SCENES_ON_HOME}</span>
          <div className="sh-arrchips" role="group" aria-label="Scenes on Home">
            {scenes.filter((x) => all || first.has(x.id) || chosen.includes(x.id)).map((x) => {
              const on = chosen.includes(x.id);
              return <button key={x.id} type="button" className="sh-pill" aria-pressed={on} disabled={!on && chosen.length >= SCENES_ON_HOME} onClick={() => flip(x.id)}>{x.name}</button>;
            })}
            {left > 0 && <button type="button" className="sh-quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${left} more`}</button>}
          </div>
        </div>
      )}
    </>
  );
}

/** Title, Undo and Done. It stays in view: Done is never more than a glance away. */
export function ArrangeTop({ title, arrange, onDone }: { title: string; arrange: Arrange; onDone: () => void }) {
  return (
    <div className="sh-arrtop">
      <h1 className="sh-say">{title}</h1>
      <button type="button" className="sh-rb" aria-label="Undo" title="Undo" disabled={!arrange.canUndo} onClick={arrange.undo}><Undo2 size={17} /></button>
      <button type="button" className="sh-pill is-strong" onClick={onDone}>Done</button>
    </div>
  );
}

function Floor({ floor, name, arrange, open, onOpen }: { floor: HomeFloor; name: string | null; arrange: Arrange; open: string | null; onOpen: (id: string) => void }) {
  const rooms = floor.rooms.filter((r) => (r.lines.length || r.sensors.length) && !r.hidden);
  const drag = useReorder({
    mode: 'list',
    nameOf: (id) => arrange.roomOf(id)?.label ?? rooms.find((r) => r.id === id)?.name ?? '',
    onMove: (from, to) => arrange.move(rooms[from].id, rooms[to].id),
  });
  if (!rooms.length) return null;
  return (
    <section>
      {name && <h2 className="sh-floor-name">{name}</h2>}
      <div ref={drag.box} className="sh-arrlist" role="list" aria-label={name ? `Rooms: ${name}` : 'Rooms'}>
        {rooms.map((r) => (
          <EditRoom key={r.id} room={r} saved={arrange.roomOf(r.id)} open={open === r.id} arrange={arrange} grip={drag.grip} onOpen={onOpen} />
        ))}
      </div>
      {drag.said}
    </section>
  );
}

interface RoomProps {
  room: HomeRoom;
  saved: ArrangedRoom | undefined;
  open: boolean;
  arrange: Arrange;
  grip: Reorder['grip'];
  onOpen: (id: string) => void;
}

const EditRoom = memo(function EditRoom({ room: plain, saved, open, arrange, grip, onOpen }: RoomProps) {
  const room = useArranged(plain, saved);
  const lines = room.lines.filter((l) => !l.quiet);
  const shown = lines.filter((l) => !room.hiddenLines.includes(l.key));
  const off = lines.length - shown.length;
  const words = [shown.map((l) => l.name).join(', '), off ? `${off} hidden` : ''].filter(Boolean).join(' · ');
  return (
    <div data-move={room.id} role="listitem" className={`sh-arrroom${open ? ' is-open' : ''}`}>
      <div className="sh-arrhead">
        {/* Devices without a room always come last. */}
        {room.id === OTHER ? <span className="sh-arrgrip" /> : <button type="button" className="sh-arrgrip" aria-label={`Move ${room.name}`} title="Drag, or use the arrow keys" {...grip}><GripVertical size={18} /></button>}
        <button type="button" className="sh-arropen" aria-expanded={open} onClick={() => onOpen(room.id)}>
          <span><b>{room.name}</b><small>{words || (room.sensors.length ? 'Readings' : 'Nothing to show')}</small></span>
          <ChevronDown size={18} aria-hidden />
        </button>
        <button type="button" className="sh-arrbtn is-eye" aria-label={`Hide ${room.name}`} onClick={() => arrange.patch(room.id, { hidden: true })}><Eye size={18} /></button>
      </div>
      {open && (
        <div className="sh-arrbody">
          <RoomName room={room} arrange={arrange} />
          <ArrangeLines room={room} arrange={arrange} />
          <PutBack room={room} saved={saved} arrange={arrange} />
        </div>
      )}
    </div>
  );
}, (a, b) => a.room === b.room && a.saved === b.saved && a.open === b.open && a.grip === b.grip && (!a.open || a.arrange === b.arrange));

export function RoomName({ room, arrange }: { room: HomeRoom; arrange: Arrange }) {
  return (
    <label className="sh-arrname">
      <span>Name</span>
      <NameField key={room.name} value={room.name} label="Room name" onSave={(label) => arrange.patch(room.id, { label })} />
    </label>
  );
}

/** One way back to how Home Assistant has the room. Undo takes this back too. */
export function PutBack({ room, saved, arrange }: { room: HomeRoom; saved: ArrangedRoom | undefined; arrange: Arrange }) {
  if (!isArranged(saved)) return null;
  return (
    <button
      type="button"
      className="sh-quiet"
      onClick={() => arrange.patch(room.id, { label: undefined, lineOrder: undefined, lineNames: undefined, hiddenLines: [] })}
    >Put this room back to normal</button>
  );
}

function HiddenRoom({ room, saved, onShow }: { room: HomeRoom; saved: ArrangedRoom | undefined; onShow: () => void }) {
  const { name } = useArranged(room, saved);
  return (
    <div className="sh-arrline is-hidden">
      <EyeOff className="sh-arrglyph" size={18} aria-hidden />
      <b>{name}</b>
      <button type="button" className="sh-pill" aria-label={`Show ${name} on Home`} onClick={onShow}>Show</button>
    </div>
  );
}
