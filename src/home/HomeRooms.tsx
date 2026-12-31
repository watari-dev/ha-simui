import { Fragment, memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useAggregate } from '../hass/context';
import type { HomeFloor, HomeModel, HomeRoom, Line } from './model';
import { toColumns } from './pack';
import { LineRow } from './rows';
import { RoomCard } from './RoomCard';
import { markOf, offlineText, pickLines } from './status';

/** The last answer, so a page that opens again is right at once. */
let lastCount = 0;

/** How many card columns fit: the panel's own width, not the window's. 0 until it has been measured. */
export function useColumns() {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(lastCount);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = (width: number) => { if (width) setCount((lastCount = Math.max(1, Math.min(4, Math.floor((width + 16) / 376))))); };
    // Asking makes the browser lay out the page there and then: only when there is nothing to go by.
    if (!lastCount) fit(el.clientWidth);
    const ro = new ResizeObserver(([e]) => fit(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, count] as const;
}

type Menu = (x: number, y: number, line: Line, room: HomeRoom) => void;

export const HomeRooms = memo(function HomeRooms({ model, tab, only, quiet, onOpen, onMenu }: {
  model: HomeModel; tab: string | null; only: string | null;
  /** Something else is on the page, so an empty list needs no words. */
  quiet?: boolean;
  onOpen: (roomId: string) => void; onMenu: Menu;
}) {
  const [ref, count] = useColumns();
  const all = useMemo(() => model.floors.flatMap((f) => f.rooms).filter((r) => !r.hidden && !r.aside && r.lines.length), [model]);
  const ids = useMemo(() => all.flatMap((r) => r.lines.flatMap((l) => l.ids)), [all]);
  // Which rooms have anything to say right now: one string, so a change of value alone does nothing.
  const visible = useAggregate((s) => all.map((r) => {
    const lines = r.lines.filter((l) => !r.hiddenLines.includes(l.key));
    const p = pickLines(lines, lines.map((l) => markOf(l, s)).join(''), tab);
    const seen = !tab && r.cameras.length > 0 && lines.some((l) => l.kind === 'camera' && markOf(l, s) !== 'o');
    return p.lines.length || seen ? 1 : p.offline.length ? (tab ? 2 : 1) : 0;
  }).join(''), ids);
  const show = useMemo(() => new Set(all.filter((_, i) => visible[i] === '1').map((r) => r.id)), [all, visible]);
  // On a device page a room that only has offline things is a name at the end, not a card.
  const gone = all.filter((r, i) => visible[i] === '2' && (!only || r.floorId === only));
  const floors = model.floors
    .filter((f) => !only || f.id === only)
    .map((f) => {
      const rooms = f.rooms.filter((r) => show.has(r.id));
      return { f, rooms, span: Math.max(1, Math.min(count, rooms.length)) };
    })
    .filter((x) => x.rooms.length || (x.f.climate.length > 0 && (!tab || tab === 'climate')));

  return (
    <div ref={ref} className="sh-floors" style={{ '--n': count || 1 } as CSSProperties}>
      {count > 0 && floors.map(({ f, rooms, span }) => (
        <section key={f.id ?? 'none'} className="sh-floor" style={{ gridColumn: `span ${span}` }}>
          {(f.name || model.floors.length > 1) && <FloorHead floor={f} climate={!tab || tab === 'climate'} />}
          <div className="sh-cols">
            {toColumns(rooms, span, tab).map((column, i) => (
              <div key={i} className="sh-col">
                {column.map((r) => <RoomCard key={r.id} room={r} tab={tab} onOpen={onOpen} onMenu={onMenu} />)}
              </div>
            ))}
          </div>
        </section>
      ))}
      {gone.length > 0 && (
        <p className="sh-quiet">
          Offline in {gone.map((r, i) => <Fragment key={r.id}>{i > 0 && ', '}<button type="button" onClick={() => onOpen(r.id)}>{r.name}</button></Fragment>)}
        </p>
      )}
      {!floors.length && !gone.length && !quiet && <Empty>{tab ? 'Nothing here right now.' : 'No rooms to show. Use More, then Arrange Home, to bring some back.'}</Empty>}
    </div>
  );
});

export const Empty = ({ children }: { children: ReactNode }) => <p className="sh-empty">{children}</p>;

function FloorHead({ floor, climate }: { floor: HomeFloor; climate: boolean }) {
  return (
    <div className="sh-floor-head">
      <h2 className="sh-floor-name">{floor.name ?? 'Elsewhere'}</h2>
      {climate && floor.climate.map((l) => <div key={l.key} className="sh-inline"><LineRow line={l} /></div>)}
    </div>
  );
}

/** Things that belong to nobody's room: the alarm, energy, a running dryer. */
export const HouseStrip = memo(function HouseStrip({ lines, tab }: { lines: Line[]; tab: string | null }) {
  const [all, setAll] = useState(false);
  const ids = useMemo(() => lines.flatMap((l) => l.ids), [lines]);
  const marks = useAggregate((s) => lines.map((l) => markOf(l, s)).join(''), ids);
  // A tab was given its own lines already, and shows every one of them.
  const { lines: shown, offline, more } = useMemo(() => {
    const p = pickLines(lines, marks, null);
    if (!tab && !all) return p;
    const gone = new Set(p.offline);
    return { lines: lines.filter((l, i) => marks[i] !== 'o' && (l.kind !== 'appliance' || marks[i] === 'a')), offline: [...gone], more: 0 };
  }, [lines, marks, tab, all]);
  if (!shown.length && !offline.length) return null;
  return (
    <div className={`sh-card sh-house${shown.length === 4 && !offline.length && !more ? ' is-four' : ''}`}>
      {shown.map((l) => <LineRow key={l.key} line={l} />)}
      {offline.length > 0 && <p className="sh-quiet">{offlineText(offline)}</p>}
      {more > 0 && <button type="button" className="sh-quiet" onClick={() => setAll(true)}>{more} more</button>}
    </div>
  );
});
