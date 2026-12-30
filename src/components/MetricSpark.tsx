import { useMemo } from 'react';
import { isNumber, reading } from '../dashboard/rows/words';
import { useEntity } from '../hass/context';
import type { HistoryPoint } from '../hass/history';
import { withoutRoom } from '../home/names';
import { isDead } from '../home/status';
import { formatNumber, friendly } from '../util';
import { Spark } from './spark';

/** One number with its last day drawn under it. A tap opens the full chart. */
export function MetricSpark({ entityId, name, heading, history, onOpen }: {
  entityId: string;
  name?: string;
  /** Left out of the name. */
  heading?: string;
  history: HistoryPoint[];
  onOpen: () => void;
}) {
  const entity = useEntity(entityId);
  const dead = !entity || isDead(entity);
  const full = entity ? friendly(entity) : entityId;
  const label = name ?? ((heading && withoutRoom(full, heading)) || full);
  const { value, unit } = dead ? { value: 'Offline', unit: '' } : reading(entity);
  const now = Number(entity?.state);
  const change = useMemo(() => (!dead && history.length && Number.isFinite(now) ? now - history[0].v : 0), [history, now, dead]);
  return (
    <button type="button" className={`simui-metric${dead || !isNumber(entity) ? ' is-off' : ''}`} onClick={onOpen}>
      <span className="simui-metric-name">{label}</span>
      <span className="simui-metric-value">
        <b>{value}<small>{unit}</small></b>
        {Math.abs(change) >= 0.05 && <span>{change > 0 ? '+' : '−'}{formatNumber(Math.abs(change))}</span>}
      </span>
      <span className="simui-metric-spark">{!dead && <Spark points={history} width={140} height={40} area />}</span>
    </button>
  );
}
