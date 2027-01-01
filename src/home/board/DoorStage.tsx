import { useMemo, useState, type ReactNode } from 'react';
import { Camera, DoorOpen, Lock, LockOpen, Shield, Warehouse } from 'lucide-react';
import { BigCamera, type CameraInfo } from '../../camera';
import { useTimed } from '../../camera/words';
import { useAggregate } from '../../hass/context';
import type { HassEntity } from '../../types';
import { heldFor } from '../../util';
import { useGarage, useLock, type DoorFace } from '../doors';
import { where } from '../DoorsCard';
import { useHomeActions } from '../homeContext';
import type { HomeModel, Line } from '../model';
import { alarmWords, FRONT, idsOf, mainDoors, openness, placed, placedName, worstAlarm, type Placed } from '../now';
import { isDead } from '../status';
import { useLineEntity } from '../useLine';
import { useLinger } from '../useLinger';

/** Other doors on the picture, before they are only counted. */
const CHIPS = 3;

/** Whether the picture shows this door: the doorbell hangs beside the front door, and a camera looks at its own room. */
const faces = (cam: CameraInfo, p: Placed): boolean =>
  (p.line.kind === 'lock' && (cam.doorbell || FRONT.test(cam.name)) && !/back|side|garage|patio/i.test(p.line.name)) || (!!p.room && p.room.id === cam.roomId);

/**
 * The front door: what the camera sees, and the bolt on it. The garage and any door that is open stand on top of
 * the picture. Nothing here opens on a tap.
 */
export function DoorStage({ model, cam, onAll, onOpen }: { model: HomeModel; cam: CameraInfo; onAll: () => void; onOpen: (id: string) => void }) {
  const { menu } = useHomeActions();
  const all = useMemo(() => placed(model, ['lock', 'garage', 'contact'], 'all'), [model]);
  const ids = useMemo(() => idsOf(all), [all]);
  const at = useAggregate((s) => all.map((p) => openness(p, s)).join(''), ids);
  const [main, second] = useMemo(() => mainDoors(all).map((p) => all.indexOf(p)), [all]);
  const recent = useLinger(all.flatMap((p, i) => (Number(at[i]) < 8 && p.line.kind !== 'contact' ? `${i}:${at[i]}` : [])).join(), all, CHIPS);
  const chips = [...new Set([...recent, second])].filter((i) => i !== undefined && i !== main);
  const shown = new Set([main, ...chips]);
  const open = all.filter((_, i) => !shown.has(i) && Number(at[i]) < 8);
  const { alarms } = model.watch;
  const alarm = useAggregate((s) => worstAlarm(alarms, s) ?? '', alarms);
  const says = useAggregate((s) => (alarm && !/^(disarmed|unknown|unavailable)$/.test(s[alarm]?.state ?? 'unknown') ? alarmWords(s[alarm]) : ''), [alarm]);
  const urgent = useAggregate((s) => /^(triggered|pending)$/.test(s[alarm]?.state ?? ''), [alarm]);
  const bell = <button type="button" className={`sh-chip${urgent ? ' is-hot' : ''}`} onClick={() => onOpen(alarm)}><Shield size={16} aria-hidden />{says}</button>;
  const line: Line = { key: cam.id, kind: 'camera', name: cam.name, ids: [cam.id] };
  const front = main === undefined ? null : all[main];
  const own = !!front && !faces(cam, front);
  return (
    <section className={`sh-stagebox${front ? ' has-door' : ''}`} aria-label={front ? placedName(front) : cam.name}>
      <BigCamera cam={cam} label={front ? 'short' : undefined} onOpen={() => onOpen(cam.id)} onMenu={(x, y) => menu(x, y, line)} />
      <div className="sh-onpic">
        {urgent && bell}
        {chips.map((i) => <DoorChip key={all[i].line.key} p={all[i]} />)}
        {open.length > 0 && <button type="button" className="sh-chip" onClick={onAll}><DoorOpen size={16} aria-hidden />{open.length === 1 ? `${placedName(open[0])} open` : open.length < 4 ? `Open: ${where(open)}` : `${open.length} more open`}</button>}
        {says && !urgent && bell}
        {/* The bolt is for another door than the one in the picture: then the picture says what it is. */}
        {own && <button type="button" className="sh-chip is-cam" onClick={() => onOpen(cam.id)}><Camera size={16} aria-hidden />{cam.name}</button>}
      </div>
      {front && <AnyDoor p={front} draw={(f, e) => <Foot p={front} f={f} e={e} />} />}
    </section>
  );
}

type Draw = (f: DoorFace | null, e: HassEntity | undefined) => ReactNode;

/** A lock or a garage door, or nothing known of it. */
function AnyDoor({ p, draw }: { p: Placed; draw: Draw }) {
  const e = useLineEntity(p.line.ids);
  if (!e || isDead(e)) return <>{draw(null, e)}</>;
  return p.line.kind === 'lock' ? <OneLock line={p.line} e={e} draw={draw} /> : <OneGarage line={p.line} e={e} draw={draw} />;
}
const OneLock = ({ line, e, draw }: { line: Line; e: HassEntity; draw: Draw }) => <>{draw(useLock({ line, e }), e)}</>;
const OneGarage = ({ line, e, draw }: { line: Line; e: HassEntity; draw: Draw }) => <>{draw(useGarage({ line, e }), e)}</>;

function Foot({ p, f, e }: { p: Placed; f: DoorFace | null; e: HassEntity | undefined }) {
  const { open } = useHomeActions();
  // A door that stands open says so by its sensor, and this clock is the lock's.
  const settled = !!f && /^(Locked|Unlocked|Closed)$/.test(f.words);
  const words = useTimed((now) => (!f ? 'Offline' : settled ? heldFor(f.words, e?.last_changed, now) : f.words));
  return (
    <div className={`sh-stagefoot${f?.hot ? ' is-hot' : ''}`}>
      <button type="button" onClick={() => open(p.line)}><b>{placedName(p)}</b><span>{words}</span></button>
      {f?.control}
    </div>
  );
}

function DoorChip({ p }: { p: Placed }) {
  return <AnyDoor p={p} draw={(f) => <Chip p={p} f={f} />} />;
}

function Chip({ p, f }: { p: Placed; f: DoorFace | null }) {
  const { open } = useHomeActions();
  const [asked, setAsked] = useState(false);
  const name = placedName(p);
  const Icon = p.line.kind === 'garage' ? Warehouse : f && !f.hot && f.words === 'Locked' ? Lock : LockOpen;
  const calm = !!f && /^(Locked|Closed)$/.test(f.words);
  const safe = f?.makeSafe;
  return (
    <span className={`sh-chip${f?.hot ? ' is-hot' : calm ? ' is-calm' : ''}`}>
      <button type="button" aria-label={`${name}, ${f ? f.words : 'Offline'}`} onClick={() => open(p.line)}>
        <Icon size={16} aria-hidden />{name}{!f ? ', offline' : calm || (f.hot && /^(Unlocked|Open)$/.test(f.words)) ? '' : `, ${f.words.toLowerCase()}`}
      </button>
      {/* One tap makes it safe. It stays pressed until the door answers. */}
      {f?.hot && safe && <button type="button" className="sh-chipdo" disabled={asked} aria-label={`${safe.word} ${name}`} onClick={() => { setAsked(true); window.setTimeout(() => setAsked(false), 1500); safe.run(); }}>{safe.word}</button>}
    </span>
  );
}
