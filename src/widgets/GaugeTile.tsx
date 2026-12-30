import { Tile } from '../components/Tile';
import { reading, isNumber } from '../dashboard/rows/words';
import { isDead } from '../home/status';
import { useActions, useTapHandler } from '../dashboard/useActions';
import type { WidgetProps } from '../types';
import { clamp, formatNumber, friendly } from '../util';

// Three quarters of a circle, open at the bottom.
const PATH = 'M 17.5 70.5 A 37.5 37.5 0 1 1 70.5 70.5';
const LENGTH = 2 * Math.PI * 37.5 * 0.75;

/** A number on a dial, between the sensor's own limits or 0 and 100. */
export function GaugeTile({ entity, actions, name }: WidgetProps) {
  const run = useActions();
  const onTap = useTapHandler(entity.entity_id, actions, () => run({ action: 'more-info' }, entity.entity_id));
  const a = entity.attributes;
  const min = Number(a.min ?? 0);
  const max = Number(a.max ?? 100);
  const live = !isDead(entity) && isNumber(entity);
  const part = live ? clamp((Number(entity.state) - min) / (max - min || 1), 0, 1) : 0;
  const { value, unit } = reading(entity);
  return (
    <Tile className={`simui-gauge${live ? '' : ' is-off'}`} onClick={onTap}>
      <svg viewBox="0 0 88 80" width="88" height="80" aria-hidden>
        <path d={PATH} className="simui-gauge-track" />
        {part > 0 && <path d={PATH} className="simui-gauge-fill" strokeDasharray={`${LENGTH * part} 999`} />}
      </svg>
      <span className="simui-tt">
        <b>{name ?? friendly(entity)}</b>
        <strong className="simui-big">{value}<small>{live ? unit : ''}</small></strong>
        <span>{formatNumber(min)} to {formatNumber(max)}{live ? unit : ''}</span>
      </span>
    </Tile>
  );
}
