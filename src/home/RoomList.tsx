import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Lightbulb, Music } from 'lucide-react';
import { useAggregate } from '../hass/context';
import { useDashboard, useRoute } from '../dashboard/store';
import { Find } from './Find';
import { isBare, roomNow, roomsOf, type RoomNow } from './now';
import { watched, type HomeFloor, type HomeModel, type HomeRoom } from './model';

/** One room as it is now. It is drawn again only when these few facts change. */
export function useRoomNow(room: HomeRoom): RoomNow {
  const ids = useMemo(() => [...room.lines.flatMap(watched), ...room.temperatures], [room]);
  const now = useAggregate((s) => JSON.stringify(roomNow(room, s)), ids);
  return useMemo(() => JSON.parse(now) as RoomNow, [now]);
}

/** Every room, always in the same place, with a small mark for what is going on in it. */
export const RoomList = memo(function RoomList({ model, pages, input }: { model: HomeModel; pages: { id: string; name: string }[]; input: RefObject<HTMLInputElement | null> }) {
  const shown = useMemo(() => new Set(roomsOf(model)), [model]);
  const floors = useMemo(() => model.floors.map((f) => ({ f, rooms: f.rooms.filter((r) => shown.has(r) && !isBare(r)) })).filter((x) => x.rooms.length), [model, shown]);
  const bare = useMemo(() => [...shown].filter(isBare), [shown]);
  const aside = model.floors.flatMap((f) => f.rooms).find((r) => r.aside && !r.hidden);
  return (
    <aside
      className="sh sh-list"
      style={{ '--rooms': floors.reduce((n, x) => n + x.rooms.length, 0) + (aside || bare.length ? 1 : 0), '--floors': floors.length } as CSSProperties}
    >
      <Find model={model} pages={pages} input={input} hint="/"><Rooms floors={floors} bare={bare} aside={aside} /></Find>
    </aside>
  );
});

/** Only this follows the address. */
function Rooms({ floors, bare, aside }: { floors: { f: HomeFloor; rooms: HomeRoom[] }[]; bare: HomeRoom[]; aside?: HomeRoom }) {
  const { goHome, openRoom } = useDashboard();
  const route = useRoute();
  const at = route.kind === 'room' ? route.id : null;
  const [asked, setAsked] = useState(false);
  const rest = bare.length + (aside ? 1 : 0);
  const every = rest === 1 || asked || at === aside?.id && !!at || bare.some((r) => r.id === at);

  // A long home scrolls inside the list. The open room is never out of sight.
  const nav = useRef<HTMLElement>(null);
  const fresh = useRef(true);
  useEffect(() => {
    const first = fresh.current;
    fresh.current = false;
    if (first && !at) return; // Home is at the top; asking where costs a whole layout
    const el = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (el && nav.current) {
      const top = el.offsetTop - nav.current.offsetTop;
      if (top < nav.current.scrollTop || top + el.offsetHeight > nav.current.scrollTop + nav.current.clientHeight) nav.current.scrollTop = top - nav.current.clientHeight / 2;
    }
  }, [at]);

  return (
    <nav ref={nav} aria-label="Rooms">
      <button type="button" aria-current={route.kind === 'home' ? 'page' : undefined} onClick={goHome}><b>Home</b></button>
      {floors.map(({ f, rooms }) => (
        <section key={f.id ?? 'none'} aria-label={f.name ?? (floors.length > 1 ? 'Elsewhere' : 'Rooms')}>
          {(f.name || floors.length > 1) && <p aria-hidden>{f.name ?? 'Elsewhere'}</p>}
          {rooms.map((r) => <Item key={r.id} room={r} here={r.id === at} onOpen={openRoom} />)}
        </section>
      ))}
      {rest > 1 && <button type="button" className="is-aside" aria-expanded={every} onClick={() => setAsked(!every)}><b>{every ? 'Fewer places' : `${rest} more place${rest === 1 ? '' : 's'}`}</b></button>}
      {rest === 1 && <i className="is-aside" />}
      {every && bare.map((r) => <Item key={r.id} room={r} here={r.id === at} onOpen={openRoom} />)}
      {every && aside && <button type="button" aria-current={at === aside.id ? 'page' : undefined} onClick={() => openRoom(aside.id)}><b>Not in a room</b><em>{aside.lines.length}</em></button>}
    </nav>
  );
}

const Item = memo(function Item({ room, here, onOpen }: { room: HomeRoom; here: boolean; onOpen: (id: string) => void }) {
  const n = useRoomNow(room);
  return (
    <button type="button" aria-current={here ? 'page' : undefined} onClick={() => onOpen(room.id)}>
      <b title={room.name}>{room.name}</b>
      {n.open && <small className={n.hot ? 'is-hot' : ''}>{n.open === 'Unlocked' ? n.open : 'Open'}</small>}
      {n.music && <Music size={14} role="img" aria-label="music playing" />}
      {n.lit > 0 && <Lightbulb className="is-lit" size={15} role="img" aria-label={n.lit === 1 ? '1 light on' : `${n.lit} lights on`} />}
      <em>{n.temp === null ? '' : `${n.temp}°`}</em>
    </button>
  );
});
