import { useMemo, useState, type ReactNode } from 'react';
import { useAggregate, useHassSource } from '../hass/context';
import { useHistory, type HistoryWindow } from '../hass/history';
import { drawable } from '../components/spark';
import { Near } from '../components/Near';
import { plainName, withoutRoom } from '../home/names';
import type { TileConfig } from '../editor/types';
import { domainOf } from '../util';
import { EntityRow } from './EntityRow';
import { Reading } from './rows/ReadingRow';
import { useActions } from './useActions';

export type Tiles = Record<string, TileConfig>;
const DAY: HistoryWindow = { value: 24, unit: 'h' };
const CHUNK = 20;
/** How many more each tap on "12 more" adds, so a list of thousands still answers at once. */
const MORE = 50;

/** A heading above a card, as on a room's own page. */
export function Section({ title, aside, bare, children }: { title?: string; aside?: ReactNode; bare?: boolean; children: ReactNode }) {
  return (
    <section className="sh-room simui-group">
      {title && <h3><b>{title}</b>{aside && <span>{aside}</span>}</h3>}
      {bare ? children : <div className="sh-card">{children}</div>}
    </section>
  );
}

/** "57 of 60 running", next to a heading. */
export function CountOn({ ids, word }: { ids: string[]; word: string }) {
  const n = useAggregate((s) => ids.reduce((k, id) => k + (s[id]?.state === (s[id]?.attributes.device_class === 'problem' ? 'off' : 'on') ? 1 : 0), 0), ids);
  return <>{n} of {ids.length} {word}</>;
}

export interface RowListProps {
  ids: string[];
  tiles?: Tiles;
  /** Left out of every name, e.g. the room. */
  heading?: string;
  /** Rows before "N more". */
  limit?: number;
  careful?: boolean;
  volume?: boolean;
  /** Side by side when the card is wide. */
  wide?: boolean;
  /** Full lines even when they are all sensors, or short ones even when they are all doors and motion. */
  lines?: boolean;
  empty?: string;
}

const isSensor = (id: string) => domainOf(id) === 'sensor' || domainOf(id) === 'binary_sensor';

/** Devices on lines, a few first and the rest on request. */
export function RowList({ ids, tiles, heading, limit = CHUNK, careful, volume, wide, lines, empty = 'Nothing here yet.' }: RowListProps) {
  const run = useActions();
  const source = useHassSource();
  const [extra, setExtra] = useState(0);
  // Never "1 more": the line would take the room of the thing it hides.
  const shown = ids.length <= limit + extra + 1 ? ids : ids.slice(0, limit + extra);
  const left = ids.length - shown.length;
  const readings = !lines && ids.every(isSensor) && (lines === false || ids.some((id) => domainOf(id) === 'sensor'));
  const kinds = new Set(readings && ids.length > 1 ? ids.map((id) => source.getStates()[id]?.attributes.device_class) : []);
  const same = kinds.size === 1 && (kinds.has('power') || kinds.has('temperature')); // the unit beside it says which

  // One request for the whole list. Only kinds where a line can say something.
  const key = shown.join();
  const drawn = useMemo(
    () => shown.slice(0, 60).filter((id) => drawable(source.getStates()[id]?.attributes.device_class)),
    [key, source], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const history = useHistory(drawn, DAY);

  if (!ids.length) return <p className="sh-quiet">{empty}</p>;

  const row = (id: string) => {
    const tile = tiles?.[id];
    if (!readings) {
      return <EntityRow key={id} entityId={id} actions={tile?.actions} name={tile?.name} heading={heading} careful={careful} volume={volume} points={history[id]} />;
    }
    const tap = tile?.actions?.tap;
    return (
      <Reading
        key={id}
        id={id}
        name={(full, dc) => {
          if (tile?.name) return tile.name;
          const n = plainName((heading && withoutRoom(full, heading)) || full, dc);
          return same ? n.replace(/\s+(power|temperature)$/i, '') || n : n;
        }}
        points={history[id]}
        onOpen={() => run(tap ?? { action: 'more-info' }, id)}
      />
    );
  };
  const parts = Array.from({ length: Math.ceil(shown.length / CHUNK) }, (_, i) => shown.slice(i * CHUNK, (i + 1) * CHUNK));
  const draw = (some: string[], n: number) =>
    n ? <Near key={n} height={some.length * (readings ? 44 : 58)}>{some.map(row)}</Near> : some.map(row);

  return (
    <>
      {wide ? <div className="simui-wide">{parts.map(draw)}</div> : parts.map(draw)}
      {(left > 0 || extra > 0) && (
        <button type="button" className="sh-quiet" onClick={() => setExtra(left ? extra + MORE : 0)}>
          {left ? `${left} more` : 'Show fewer'}
        </button>
      )}
    </>
  );
}
