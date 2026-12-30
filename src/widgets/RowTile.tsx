import { EntityRow } from '../dashboard/EntityRow';
import { useHistory } from '../hass/history';
import { drawable } from '../components/spark';
import type { WidgetProps } from '../types';

const DAY = { value: 24, unit: 'h' } as const;

/** Any device as a card: the same line it has in a list. */
export function RowTile({ entity, actions, name }: WidgetProps) {
  const id = entity.entity_id;
  const history = useHistory(drawable(entity.attributes.device_class) ? [id] : [], DAY);
  return <div className="sh-card"><EntityRow entityId={id} actions={actions} name={name} points={history[id]} /></div>;
}
