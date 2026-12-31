import { useMemo } from 'react';
import { useEntityKeys, useHassSource } from '../hass/context';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { plainName } from '../home/names';
import { Section, type Tiles } from '../dashboard/RowList';
import { energyRoles } from '../dashboard/presets/power';
import type { Block, GraphKind } from '../dashboard/types';
import { useActions } from '../dashboard/useActions';
import { friendly } from '../util';
import { EnergyGraph, SourceSplit } from './EnergyGraph';
import { Openings, RoomRanges, UsedMost } from './lists';
import type { Roles } from './power';
import './graphs.css';

const WORDS: Record<GraphKind, RegExp> = {
  rooms: /\s+(air )?temperature( sensor)?$/i, doors: /$^/, used: /\s+(power|circuit|consumption|usage)( sensor)?$/i, energy: /$^/, sources: /$^/,
};

/** A graph as a card on a page of blocks. */
export function GraphBlock({ block }: { block: Block }) {
  const source = useHassSource();
  const keys = useEntityKeys();
  const run = useActions();
  const { options: o, tiles } = block as { options?: Partial<Roles> & { graph?: GraphKind }; tiles?: Tiles };
  const kind = o?.graph ?? 'energy';
  const ids = block.entityIds;

  const things = useMemo(() => {
    const states = source.getStates();
    return ids.filter((id) => states[id]).map((id) => {
      const full = plainName(friendly(states[id]), states[id].attributes.device_class);
      return { ids: [id], name: tiles?.[id]?.name ?? (full.replace(WORDS[kind], '') || full) };
    });
  }, [ids, tiles, kind, keys, source]);

  const said = JSON.stringify([o?.solar, o?.load, o?.grid, o?.battery, o?.gridSign, o?.batterySign]);
  const roles = useMemo<Roles>(() => {
    const [solar, load, grid, battery, gridSign, batterySign] = JSON.parse(said) as [string?, string?, string?, string?, (1 | -1)?, (1 | -1)?];
    const own = { solar: solar ?? undefined, load: load ?? undefined, grid: grid ?? undefined, battery: battery ?? undefined, gridSign: gridSign ?? undefined, batterySign: batterySign ?? undefined };
    if (solar || load || grid || battery || kind === 'used') return own;
    // A card with no parts chosen works them out from its readings.
    const states = source.getStates();
    const r = energyRoles(ids.flatMap((id) => states[id] ?? []));
    return { solar: r.solar?.entity_id, load: r.load?.entity_id, grid: r.grid?.entity_id, battery: r.battery?.entity_id };
  }, [said, kind, ids, source]);

  const open = (id: string) => run(tiles?.[id]?.actions?.tap ?? { action: 'more-info' }, id);
  const list = kind === 'rooms' || kind === 'doors' || kind === 'used';
  const empty = list ? !things.length : !roles.load && !roles.grid && !roles.solar;
  return (
    <Section title={block.title}>
      <ErrorBoundary fallback={<p className="sh-quiet">This graph cannot be shown.</p>}>
        <div className="sg">
          {empty ? <p className="sh-quiet">{list ? 'Nothing here yet.' : 'Choose which readings are your sun, home and grid.'}</p>
            : kind === 'rooms' ? <RoomRanges rooms={things} onOpen={open} />
              : kind === 'doors' ? <Openings doors={things} onOpen={open} />
                : kind === 'used' ? <UsedMost devices={things} roles={roles} onOpen={open} />
                  : kind === 'sources' ? <SourceSplit roles={roles} />
                    : <EnergyGraph roles={roles} />}
        </div>
      </ErrorBoundary>
    </Section>
  );
}
