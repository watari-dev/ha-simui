import { useMemo } from 'react';
import { useAggregate, useEntityKeys, useHassSource } from '../../hass/context';
import { useAreas, useRegistry } from '../areas';
import { candidatesOf, resolveSource } from '../presets/index';
import { RowList, Section, type Tiles } from '../RowList';
import type { Block } from '../types';
import type { GroupOptions } from './GroupBlock';

/**
 * A list of devices. With `block.source` the members are looked up live, and the card
 * leaves when nothing matches (`hideWhenEmpty`, on unless it says otherwise).
 */
export function ListBlock({ block }: { block: Block }) {
  return block.source ? <FoundList block={block} /> : <Listed block={block} ids={block.entityIds} />;
}

function FoundList({ block }: { block: Block }) {
  const areas = useAreas();
  const registry = useRegistry();
  const hass = useHassSource();
  const keys = useEntityKeys();
  const source = block.source!;
  // Everything it could ever list, worked out when devices are added. Live, only these are read.
  const candidates = useMemo(
    () => candidatesOf(source, hass.getStates(), (id) => areas?.[id]?.areaName, registry),
    [keys, source, areas, registry], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const joined = useAggregate((states) => {
    const found = resolveSource(source, states, (id) => areas?.[id]?.areaName, undefined, candidates);
    // "Downlights" says it for the four bulbs in it.
    const inside = new Set(found.flatMap((id) => (states[id]?.attributes.entity_id as string[] | undefined) ?? []));
    return found.filter((id) => !inside.has(id)).join();
  }, candidates);
  const ids = useMemo(() => (joined ? joined.split(',') : []), [joined]);
  if (!ids.length && (source.hideWhenEmpty ?? true)) return null;
  return <Listed block={block} ids={ids} />;
}

function Listed({ block, ids }: { block: Block; ids: string[] }) {
  const { tiles, options = {} } = block as { tiles?: Tiles; options?: GroupOptions };
  return (
    <Section title={block.title}>
      <RowList ids={ids} tiles={tiles} heading={block.title} limit={options.limit} lines={options.lines} careful={options.careful} wide={block.span !== 1} empty="Nothing right now." />
    </Section>
  );
}
