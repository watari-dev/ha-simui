import { memo, useMemo, useState, type CSSProperties } from 'react';
import { Lightbulb } from 'lucide-react';
import { useAggregate, useCallService, useHassSource } from '../hass/context';
import type { HassEntities } from '../types';
import { allDark, lightsOf, roomsOf } from './now';
import { bringBack, remember } from './wasOn';
import { useLinger } from './useLinger';
import { lampColor } from './lampColor';
import type { HomeModel, HomeRoom, Line } from './model';
import { countWord } from './names';
import { Rail } from './Rail';
import { Disc, Row, Toggle } from './Row';
import { canDim } from './rows';
import { ICON } from './rowTypes';
import { isDead, markOf } from './status';
import { AllOff } from './useAllOff';

const AT_REST = 3;

/** Rooms with a light on, and for a minute the ones that had one. */
export function useLitRooms(rooms: HomeRoom[], most: number): { shown: HomeRoom[]; lit: number } {
  const ids = useMemo(() => rooms.flatMap((r) => lightsOf(r).flatMap((l) => l.ids)), [rooms]);
  const said = useAggregate((s) => rooms.flatMap((r, i) => (lightsOf(r).some((l) => markOf(l, s) === 'a') ? `${i}:0` : [])).join(), ids);
  const at = useLinger(said, rooms, most);
  return { shown: at.map((i) => rooms[i]), lit: said ? said.split(',').length : 0 };
}

/** Lights, one line for each room that has one on. */
export const GlanceLights = memo(function GlanceLights({ model, most, onRoom, onAll }: { model: HomeModel; most: number; onRoom: (id: string) => void; onAll: () => void }) {
  const rooms = useMemo(() => roomsOf(model).filter((r) => lightsOf(r).length), [model]);
  const all = useMemo(() => rooms.flatMap(lightsOf), [rooms]);
  const ids = useMemo(() => rooms.flatMap((r) => r.lines.filter((l) => l.kind === 'light').flatMap((l) => l.ids)), [rooms]);
  const { shown: recent, lit } = useLitRooms(rooms, most);
  const shown = recent.length ? recent.slice(0, most) : rooms.slice(0, AT_REST);
  // What the lines above do not say: "dark" is only a room that has said so.
  const words = useAggregate((s) => {
    const left = rooms.filter((r) => !shown.includes(r));
    const on = left.filter((r) => lightsOf(r).some((l) => markOf(l, s) === 'a')).length;
    if (on) return `${countWord(on)} more room${on === 1 ? ' is' : 's are'} lit`;
    if (!lit && rooms.every((r) => allDark(r.lines.filter((l) => l.kind === 'light'), s))) return 'Every room is dark';
    const dark = left.filter((r) => allDark(r.lines.filter((l) => l.kind === 'light'), s)).length;
    return dark ? `${dark} more room${dark === 1 ? ' is' : 's are'} dark` : left.length ? 'All rooms' : '';
  }, ids);
  if (!rooms.length) return null;
  return (
    <section className="sh-room">
      <h2><b>Lights</b><AllOff lines={all} /></h2>
      <div className="sh-card">
        {shown.map((r) => <RoomLights key={r.id} room={r} onRoom={onRoom} />)}
        {words && <button type="button" className="sh-quiet is-in" onClick={onAll}>{words}</button>}
      </div>
    </section>
  );
});

const litIds = (lines: Line[], s: HassEntities) => lines.flatMap((l) => l.ids).filter((id) => s[id]?.state === 'on');

/** All the lights of a room as one lamp. The slider moves the ones that are on. */
export function useRoomLights(room: HomeRoom) {
  const source = useHassSource();
  const call = useCallService();
  const lines = useMemo(() => lightsOf(room), [room]);
  const ids = useMemo(() => lines.flatMap((l) => l.ids), [lines]);
  const said = useAggregate((s) => {
    const on = litIds(lines, s).map((id) => s[id]!);
    const dims = on.filter((e) => canDim(e) && e.attributes.brightness != null);
    const mean = dims.reduce((n, e) => n + Number(e.attributes.brightness), 0) / dims.length;
    const could = on.length ? dims.length > 0 : ids.some((id) => s[id] && !isDead(s[id]) && canDim(s[id]));
    return [
      lines.filter((l) => markOf(l, s) === 'a').length,
      on.length ? (dims.length ? Math.max(1, Math.round((mean / 255) * 100)) : 100) : 0,
      could ? 1 : 0,
      ids.every((id) => isDead(s[id])) ? 1 : 0,
      lampColor(dims[0] ?? on[0]),
    ].join('|');
  }, ids).split('|');
  const [lit, level] = [Number(said[0]), Number(said[1])];

  const send = (service: string, to: string[], data?: Record<string, unknown>): Promise<boolean> =>
    Promise.resolve(call('light', service, data, { entity_id: to })).then(() => true, () => false);
  /** The lamps a command is for: the lit ones, else the last lit ones, else all of them. */
  const target = () => {
    const states = source.getStates();
    const on = litIds(lines, states);
    if (on.length) { remember(ids, states); return on; }
    return bringBack(ids, (id) => !isDead(states[id]));
  };
  return {
    lines, ids, lit, level, dims: said[2] === '1', dead: said[3] === '1', color: said[4],
    flip: () => send(lit ? 'turn_off' : 'turn_on', target()),
    set: (v: number) => (v > 0 ? send('turn_on', target(), { brightness_pct: v }) : send('turn_off', target())),
  };
}

const RoomLights = memo(function RoomLights({ room, onRoom }: { room: HomeRoom; onRoom: (id: string) => void }) {
  const r = useRoomLights(room);
  const [live, setLive] = useState<number | null>(null);
  const line = useMemo<Line>(() => ({ key: `lights:${room.id}`, kind: 'light', name: room.name, ids: r.ids }), [room, r.ids]);
  if (r.dead) return <Row line={line} className="is-off" lead={<Disc on={false} label=""><i className="sh-dash" /></Disc>} state="Offline" onOpen={() => onRoom(room.id)} />;
  const v = live ?? r.level;
  const on = v > 0;
  const n = r.lit || 1;
  const words = !on ? 'Off' : `${n} light${n === 1 ? '' : 's'}${r.dims ? `, ${Math.round(v)}%` : ' on'}`;
  return (
    <Row
      line={line}
      className={on ? 'is-lit' : ''}
      style={{ '--lamp': r.color } as CSSProperties}
      lead={<Disc on={on} label={`${room.name} lights on or off`} onToggle={() => void r.flip()}><Lightbulb {...ICON} /></Disc>}
      state={words}
      onOpen={() => onRoom(room.id)}
      control={r.dims
        ? <Rail value={r.level} label={`${room.name} brightness`} text={(x) => (x <= 0 ? 'Off' : `${Math.round(x)}%`)} onLive={setLive} onSet={r.set} />
        : <Toggle on={on} label={`${room.name} lights`} onToggle={() => void r.flip()} />}
    />
  );
});
