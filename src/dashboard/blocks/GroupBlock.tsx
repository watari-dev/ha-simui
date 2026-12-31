import { useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { MetricSpark } from '../../components/MetricSpark';
import { useAggregate, useHassSource } from '../../hass/context';
import { useHistory, type HistoryPoint } from '../../hass/history';
import { HomeActionsProvider } from '../../home/homeContext';
import type { Line } from '../../home/model';
import { Rail } from '../../home/Rail';
import { Disc, Row } from '../../home/Row';
import { isBlank, isDead } from '../../home/status';
import { useLineCall } from '../../home/useLine';
import { domainOf, prettyState } from '../../util';
import type { HassEntities, HassEntity } from '../../types';
import { useAreas, type AreaMap } from '../areas';
import { countable } from '../presets/index';
import { attentionIds } from '../rows/words';
import { CountOn, RowList, Section, type RowListProps, type Tiles } from '../RowList';
import { useDashboard } from '../store';
import { useActions } from '../useActions';
import type { Block, GroupAxis } from '../types';

const LAUNCHER = 'category.';
const PAGE_NAMES: Record<string, string> = {
  lights: 'Lights', climate: 'Climate', media: 'Media', security: 'Security', sensors: 'Sensors', power: 'Energy', scenes: 'Scenes', server: 'System',
};

/** What the ready-made pages ask of a group. Saved with the block, so all of it is optional. */
export interface GroupOptions {
  /** Rows before "N more". */
  limit?: number;
  /** `false`: short lines for every sensor, doors and motion too. */
  lines?: false;
  /** Ask before turning one off. */
  careful?: boolean;
  /** `value`: the biggest number first, kept up to date. */
  sort?: 'value';
  /** "57 of 60 running" beside the heading. */
  count?: string;
}

/** Related devices on one card. `axis` splits them under small headings. */
export function GroupBlock({ block }: { block: Block }) {
  const { tiles, options = {} } = block as { tiles?: Tiles; options?: GroupOptions };
  const ids = block.entityIds;
  if (ids.length && ids.every((id) => id.startsWith(LAUNCHER))) return <Launcher block={block} />;

  const list: RowListProps = {
    ids, tiles, heading: block.title, limit: options.limit, careful: options.careful,
    volume: block.tile === 'slider', wide: block.span !== 1,
  };
  const axis = block.axis ?? 'none';
  const split = axis === 'room' || axis === 'floor' || axis === 'device-class';
  const lights = ids.length > 1 && ids.every((id) => domainOf(id) === 'light');
  return (
    <Section title={block.title} aside={options.count && ids.length > 1 ? <CountOn ids={ids} word={options.count} /> : undefined}>
      {lights && <AllLights ids={ids} />}
      {axis === 'metrics' ? <Wall ids={ids} tiles={tiles} heading={block.title} />
        : options.sort === 'value' ? <Sorted list={list} by={biggest} /> : block.tile === 'statusboard' ? <Sorted list={list} by={openFirst} /> : split ? <Split list={list} axis={axis} /> : <RowList {...list} />}
    </Section>
  );
}

const amount = (e: HassEntity | undefined) => {
  if (!e || isDead(e)) return -1;
  const n = Math.abs(Number(e.state));
  return Number.isFinite(n) ? n * (e.attributes.unit_of_measurement === 'kW' ? 1000 : 1) : -1;
};

/** Rows change places at most this often: a list that jumps cannot be read. */
const SETTLE = 15000;

const biggest = (ids: string[], s: HassEntities) => {
  const worth = new Map(ids.map((id) => [id, amount(s[id])]));
  return [...ids].sort((a, b) => worth.get(b)! - worth.get(a)!);
};
/** Open, unlocked or wrong comes first; the rest keeps its order. */
const openFirst = (ids: string[], s: HassEntities) => [...new Set([...attentionIds(s, ids), ...ids])];

function Sorted({ list, by }: { list: RowListProps; by: (ids: string[], states: HassEntities) => string[] }) {
  const held = useRef({ at: 0, key: '', of: list.ids });
  const key = useAggregate((s) => {
    const h = held.current;
    if (h.key && h.of === list.ids && Date.now() - h.at < SETTLE) return h.key;
    const next = by(list.ids, s).join();
    held.current = { at: Date.now(), key: next, of: list.ids };
    return next;
  }, list.ids);
  const ids = useMemo(() => (key ? key.split(',') : []), [key]);
  return <RowList {...list} ids={ids} />;
}

function Split({ list, axis }: { list: RowListProps; axis: GroupAxis }) {
  const areas = useAreas();
  const states = useHassSource().getStates(); // a device's kind does not change
  const parts = useMemo(() => {
    const by = new Map<string, string[]>();
    for (const id of list.ids) {
      const k = partOf(id, axis, areas, states[id]?.attributes.device_class as string | undefined);
      by.set(k, [...(by.get(k) ?? []), id]);
    }
    return [...by];
  }, [list.ids, axis, areas]); // eslint-disable-line react-hooks/exhaustive-deps
  if (parts.length < 2) return <RowList {...list} heading={list.heading ?? parts[0]?.[0]} />;
  return (
    <>
      {parts.map(([name, ids]) => (
        <div key={name} className="simui-part">
          <h4>{name}</h4>
          <RowList {...list} ids={ids} heading={axis === 'room' ? name : list.heading} />
        </div>
      ))}
    </>
  );
}

function partOf(id: string, axis: GroupAxis, areas: AreaMap | undefined, deviceClass: string | undefined): string {
  if (axis === 'floor') return areas?.[id]?.floorName ?? areas?.[id]?.areaName ?? 'Elsewhere';
  if (axis === 'room') return areas?.[id]?.areaName ?? 'Elsewhere';
  return prettyState(deviceClass ?? domainOf(id));
}

/** Saved by the old Home: buttons to the other pages. */
function Launcher({ block }: { block: Block }) {
  const { openCategory } = useDashboard();
  return (
    <Section title={block.title} bare>
      <div className="simui-pills">
        {block.entityIds.map((id) => id.slice(LAUNCHER.length)).map((page) => (
          <button key={page} type="button" className="simui-pill" onClick={() => openCategory(page)}>{PAGE_NAMES[page] ?? prettyState(page)}</button>
        ))}
      </div>
    </Section>
  );
}

/** Readings as small charts, side by side. */
function Wall({ ids, tiles, heading }: { ids: string[]; tiles?: Tiles; heading?: string }) {
  const history = useHistory(ids, DAY);
  const run = useActions();
  return (
    <div className="simui-metrics">
      {ids.map((id) => (
        <MetricSpark key={id} entityId={id} name={tiles?.[id]?.name} heading={heading} history={history[id] ?? NONE} onOpen={() => run(tiles?.[id]?.actions?.tap ?? { action: 'more-info' }, id)} />
      ))}
    </div>
  );
}
const DAY = { value: 24, unit: 'h' } as const;
const NONE: HistoryPoint[] = [];

/** Every light in the group at once. */
function AllLights({ ids: every }: { ids: string[] }) {
  const source = useHassSource();
  // A group on the card stands for bulbs that are on it too.
  const ids = useMemo(() => countable(every, source.getStates()), [every, source]);
  const call = useLineCall(ids);
  const [live, setLive] = useState<number | null>(null);
  const line = useMemo<Line>(() => ({ key: 'all', kind: 'light', name: 'All lights', ids }), [ids]);
  const on = useAggregate((s) => ids.filter((id) => s[id]?.state === 'on').length, ids);
  const silent = useAggregate((s) => ids.every((id) => isBlank(s[id])), ids);
  const level = useAggregate((s) => {
    const lit = ids.filter((id) => s[id]?.state === 'on');
    return lit.length ? Math.round(lit.reduce((n, id) => n + Number(s[id].attributes.brightness ?? 255), 0) / lit.length / 2.55) : 0;
  }, ids);
  const set = (v: number) => (v > 0 ? call('light', 'turn_on', { brightness_pct: v }) : call('light', 'turn_off'));
  const shown = live ?? level;
  return (
    <HomeActionsProvider value={NOTHING}>
      <Row
        line={line}
        className={`simui-all ${shown > 0 ? 'is-lit' : ''}`}
        lead={<Disc on={shown > 0} label="All lights on or off" onToggle={() => call('light', on ? 'turn_off' : 'turn_on')}><SlidersHorizontal size={18} /></Disc>}
        state={on ? `${on} of ${ids.length} on` : silent ? 'Offline' : 'All off'}
        onOpen={() => {}}
        control={<Rail value={level} label="All lights brightness" text={(v) => `${Math.round(v)}%`} atEnd onLive={setLive} onSet={set} />}
      />
    </HomeActionsProvider>
  );
}
const NOTHING = { open: () => {}, menu: () => {}, goPower: () => {} };
