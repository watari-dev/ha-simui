import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAggregate } from '../hass/context';
import { RoomCameras } from '../camera';
import type { HomeRoom, Line } from './model';
import { HomeActionsProvider, useHomeActions } from './homeContext';
import { LineRow } from './rows';
import { markOf, offlineText, pickLines } from './status';

/** The first believable temperature. A flat or freezing "reading" is a broken sensor. */
export function RoomTemp({ ids }: { ids: string[] }) {
  const t = useAggregate((states) => {
    for (const id of ids) {
      const e = states[id];
      const v = Number(id.startsWith('climate.') ? e?.attributes.current_temperature : e?.state);
      if (!e || e.state === '' || !Number.isFinite(v)) continue;
      const f = e.attributes.unit_of_measurement === '°F' || Number(e.attributes.max_temp) > 50;
      if (f ? v !== 32 && v > -40 && v < 122 : v !== 0 && v > -40 && v < 50) return Math.round(v);
    }
    return '';
  }, ids);
  return t === '' ? null : <span>{t}°</span>;
}

export function RoomCard({ room, tab, small, onOpen, onMenu }: {
  room: HomeRoom;
  tab: string | null;
  small?: boolean;
  onOpen: () => void;
  onMenu: (x: number, y: number, line: Line, room: HomeRoom) => void;
}) {
  const base = useHomeActions();
  const lines = useMemo(() => room.lines.filter((l) => !room.hiddenLines.includes(l.key)), [room]);
  const ids = useMemo(() => lines.flatMap((l) => l.ids), [lines]);
  const marks = useAggregate((s) => lines.map((l) => markOf(l, s)).join(''), ids);
  const shown = useMemo(() => pickLines(lines, marks, tab), [lines, marks, tab]);
  const actions = useMemo(
    () => ({ ...base, menu: (x: number, y: number, l: Line) => onMenu(x, y, l, room) }),
    [base, onMenu, room],
  );
  const lineOf = (id: string) => room.lines.find((l) => l.key === id)!;
  const openCamera = (id: string) => base.open(lineOf(id));
  const cameraMenu = (x: number, y: number, id: string) => onMenu(x, y, lineOf(id), room);
  const only = shown.lines.length === 1 && !shown.offline.length ? shown.lines[0] : null;
  const solo = !!small && !!only && (only.kind === 'garage' || only.kind === 'cover');

  return (
    <section className="sh-room">
      <h3>
        <button type="button" onClick={onOpen}><b>{room.name}</b><ChevronRight size={15} aria-hidden /></button>
        <RoomTemp ids={room.temperatures} />
      </h3>
      <div className={`sh-card${small ? ' is-small' : ''}`}>
        {!tab && <RoomCameras cameras={room.cameras} onOpen={openCamera} onMenu={cameraMenu} />}
        <HomeActionsProvider value={actions}>
          {shown.lines.map((l) => <LineRow key={l.key} line={l} small={small} solo={solo} />)}
        </HomeActionsProvider>
        {shown.offline.length > 0 && <p className="sh-quiet">{offlineText(shown.offline)}</p>}
        {shown.more > 0 && <button type="button" className="sh-quiet" onClick={onOpen}>{shown.more} more</button>}
      </div>
    </section>
  );
}
