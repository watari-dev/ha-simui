import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronRight, Lightbulb } from 'lucide-react';
import { useAggregate } from '../../hass/context';
import type { HomeModel, HomeRoom } from '../model';
import { countWord } from '../names';
import { lightsOf, roomsOf } from '../now';
import { Rail } from '../Rail';
import { useLitRooms, useRoomLights } from '../roomLights';
import { Toggle } from '../Row';
import { isDead } from '../status';
import { AllOff } from '../useAllOff';

/** One slider for each room: the lit ones, and the first of the others where there is space. Always in the order of the home. */
export const LightDeck = memo(function LightDeck({ model, most, onRoom, onAll }: { model: HomeModel; most: number; onRoom: (id: string) => void; onAll: () => void }) {
  const rooms = useMemo(() => roomsOf(model).filter((r) => lightsOf(r).length), [model]);
  const lines = useMemo(() => rooms.flatMap(lightsOf), [rooms]);
  const gone = useAggregate((s) => rooms.map((r) => (lightsOf(r).every((l) => l.ids.every((id) => isDead(s[id]))) ? 1 : 0)).join(''), useMemo(() => lines.flatMap((l) => l.ids), [lines]));
  const { shown: recent, lit } = useLitRooms(rooms, rooms.length);
  // A room that is on the card stays there for as long as it counts. One switched off must not make way at once:
  // the next one would slide under the finger.
  const had = useRef(new Set<string>());
  const chosen = new Set([...recent.filter((r) => had.current.has(r.id)), ...recent].slice(0, most));
  // A room whose lamps are all out of reach takes no place from one that works.
  for (const dead of ['0', '1']) rooms.forEach((r, i) => { if (chosen.size < most && gone[i] === dead) chosen.add(r); });
  const shown = rooms.filter((r) => chosen.has(r));
  had.current = new Set(shown.map((r) => r.id));
  const more = lit.filter((r) => !chosen.has(r)).length;
  const left = rooms.length - shown.length;
  return (
    <section className={`sh-big sh-deck${shown.length < 2 ? ' is-one' : ''}`} aria-labelledby="sh-deck">
      <header>
        <h2 id="sh-deck">Lights</h2>
        {left > 0 && <button type="button" className="sh-link" onClick={onAll}>{more > 0 ? `${countWord(more)} more room${more === 1 ? ' is' : 's are'} lit` : 'All rooms'}<ChevronRight size={15} aria-hidden /></button>}
        <AllOff lines={lines} />
      </header>
      <div>{shown.map((r) => <RoomLight key={r.id} room={r} onRoom={onRoom} />)}</div>
    </section>
  );
});

/** How long a switch shows what was asked before it believes Home Assistant again. Some lamps take seconds. */
const PATIENCE = 8000;

const RoomLight = memo(function RoomLight({ room, onRoom }: { room: HomeRoom; onRoom: (id: string) => void }) {
  const r = useRoomLights(room);
  const [live, setLive] = useState<number | null>(null);
  // What somebody asked for shows at once, and goes back when it did not happen.
  const [asked, setAsked] = useState<boolean | null>(null);
  const lit = r.lit > 0;
  useEffect(() => {
    if (asked === null) return;
    if (asked === lit) { setAsked(null); return; }
    const t = window.setTimeout(() => setAsked(null), PATIENCE);
    return () => window.clearTimeout(t);
  }, [asked, lit]);
  const flip = () => {
    const to = !(asked ?? lit);
    setAsked(to);
    void r.flip(to).then((ok) => { if (!ok) setAsked(null); });
  };
  const v = live ?? r.level;
  const on = !r.dead && (live !== null ? live > 0 : asked ?? r.level > 0);
  const words = r.dead ? 'Offline' : !on ? 'Off' : r.dims && v > 0 ? `${Math.round(v)}%` : 'On';
  return (
    <div className={`sh-lamp${on ? ' is-lit' : ''}`} style={{ '--lamp': r.color } as CSSProperties}>
      {r.dead ? <span className="sh-disc"><i className="sh-dash" /></span>
        : <button type="button" className={`sh-disc${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={`${room.name} lights on or off`} onClick={flip}><Lightbulb size={17} strokeWidth={2} aria-hidden /></button>}
      <button type="button" className="sh-lampname" onClick={() => onRoom(room.id)}><b>{room.name}</b><span>{words}</span></button>
      {r.dead ? null : r.dims
        ? <Rail value={on ? r.level : 0} label={`${room.name} brightness`} text={(x) => (x <= 0 ? 'Off' : `${Math.round(x)}%`)} onLive={setLive} onSet={r.set} />
        : <Toggle on={on} label={`${room.name} lights`} onToggle={flip} />}
    </div>
  );
});
