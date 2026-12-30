import { useEntity } from '../../hass/context';
import { isDead } from '../../home/status';
import { domainOf, formatNumber, friendly, prettyState } from '../../util';
import type { ActionMap, TileConfig } from '../../editor/types';
import { EntityRow } from '../EntityRow';
import type { Block } from '../types';
import { useActions } from '../useActions';

/** The one thing a page leads with: a room's temperature in large type, over the line that controls it. */
export function HeroBlock({ block }: { block: Block }) {
  const id = block.entityIds[0] ?? '';
  const e = useEntity(id);
  const run = useActions();
  if (!e) return null;
  const { tiles, actions } = block as { tiles?: Record<string, TileConfig>; actions?: ActionMap };
  const own = tiles?.[id]?.actions ?? actions;
  const name = tiles?.[id]?.name ?? block.title;
  const row = <div className="sh-card"><EntityRow entityId={id} actions={own} name={name} /></div>;

  const a = e.attributes;
  const now = a.current_temperature != null ? Number(a.current_temperature) : NaN;
  if (isDead(e) || (domainOf(id) !== 'climate' && !Number.isFinite(now))) return row;

  const target = a.temperature != null ? `${formatNumber(Number(a.temperature))}°` : '';
  const doing = a.hvac_action === 'heating' && target ? `Heating to ${target}`
    : a.hvac_action === 'cooling' && target ? `Cooling to ${target}`
      : e.state === 'off' ? 'Off' : a.hvac_action === 'idle' ? 'Idle' : target ? `Set to ${target}` : prettyState(e.state);
  return (
    <div className="simui-hero">
      <button type="button" className="simui-hero-now" aria-label={`${name ?? friendly(e)} details`} onClick={() => run({ action: 'more-info' }, id)}>
        <b>{Number.isFinite(now) ? `${Math.round(now)}°` : '–'}</b>
        <span>{doing}</span>
      </button>
      {row}
    </div>
  );
}
