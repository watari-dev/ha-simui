import { memo, useMemo, type CSSProperties } from 'react';
import { Turn } from '../components/Turn';
import { useColumns } from './HomeRooms';
import { floorSpans, roomsOf, tileWords } from './now';
import { useRoomLights } from './GlanceLights';
import type { HomeModel, HomeRoom } from './model';
import { roomIcon } from './roomIcon';
import { useRoomNow } from './RoomList';

/** Every room as a small tile, under its floor. The picture is the room's light switch; the name opens the room. */
export const RoomTiles = memo(function RoomTiles({ model, onOpen, wall }: { model: HomeModel; onOpen: (id: string) => void; wall?: boolean }) {
  const shown = useMemo(() => new Set(roomsOf(model)), [model]);
  const floors = model.floors.map((f) => ({ f, rooms: f.rooms.filter((r) => shown.has(r)) })).filter((x) => x.rooms.length);
  const [ref, n] = useColumns(170);
  const { spans, rows, heads } = floorSpans(floors.map((x) => x.rooms.length), n || 1);
  return (
    <div ref={ref} className={`sh-tilefloors${wall ? ' is-wall' : ''}`} style={{ '--n': n || 1, '--rows': rows, '--heads': heads } as CSSProperties}>
      {(!wall || n > 0) && floors.map(({ f, rooms }, i) => (
        // The first floors fill the screen, the others come a frame later.
        <Turn key={f.id ?? 'none'} now={wall || i < 1} height={34 + Math.ceil(rooms.length / Math.max(2, n)) * 84}><section className="sh-room" style={wall ? { gridColumn: `span ${spans[i]}`, '--span': spans[i] } as CSSProperties : undefined}>
          {(f.name || floors.length > 1) && <h2><b>{f.name ?? 'Elsewhere'}</b></h2>}
          <div className="sh-tiles">{rooms.map((r) => <Tile key={r.id} room={r} onOpen={onOpen} wall={wall} />)}</div>
        </section></Turn>
      ))}
    </div>
  );
});

const Tile = memo(function Tile({ room, onOpen, wall }: { room: HomeRoom; onOpen: (id: string) => void; wall?: boolean }) {
  const now = useRoomNow(room);
  const lights = useRoomLights(room);
  const Icon = roomIcon(room.name);
  const words = tileWords(now);
  const temp = now.temp === null ? '' : `${now.temp}°`;
  const rest = lights.lines.length && !lights.dead ? 'Lights off' : '';
  const lit = lights.lit > 0;
  const picture = <Icon size={wall ? 22 : 19} strokeWidth={1.9} aria-hidden />;
  return (
    <div className={`sh-tile${lit ? ' is-lit' : ''}${now.hot ? ' is-hot' : ''}`} style={{ '--lamp': lights.color } as CSSProperties}>
      {lights.lines.length && !lights.dead
        ? <button type="button" className={`sh-disc${lit ? ' is-on' : ''}`} aria-pressed={lit} aria-label={`${room.name} lights`} onClick={() => void lights.flip()}>{picture}</button>
        : <span className="sh-disc">{picture}</span>}
      <button type="button" className="sh-tilename" onClick={() => onOpen(room.id)}>
        <b>{room.name}</b>
        <small>{wall ? words : words || temp || rest}</small>
      </button>
      {wall && temp && <span className="sh-tiletemp">{temp}</span>}
    </div>
  );
});
