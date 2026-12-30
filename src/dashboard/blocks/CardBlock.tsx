import { useEntity } from '../../hass/context';
import { widgetFor } from '../../widgets';
import { domainOf } from '../../util';
import type { Block } from '../types';
import type { ActionMap, TileConfig } from '../../editor/types';
import { EntityRow } from '../EntityRow';

/** One device on a card of its own. */
export function CardBlock({ block }: { block: Block }) {
  const id = block.entityIds[0] ?? '';
  const entity = useEntity(id);
  const Widget = widgetFor(domainOf(id));
  // The per-tile override wins over the block's own.
  const { tiles, actions } = block as { tiles?: Record<string, TileConfig>; actions?: ActionMap };
  const own = tiles?.[id]?.actions ?? actions;
  const name = tiles?.[id]?.name ?? block.title;
  if (!id) return <div className="sh-card"><p className="sh-quiet">Pick a device for this card.</p></div>;
  if (!entity || !Widget) return <div className="sh-card"><EntityRow entityId={id} actions={own} name={name} /></div>;
  return <Widget entity={entity} actions={own} name={name} />;
}
