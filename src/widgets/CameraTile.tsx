import { useMemo } from 'react';
import { CameraPicture } from '../camera/CameraPicture';
import { loneCamera } from '../camera/list';
import { useDashboard } from '../dashboard/store';
import { useTapHandler } from '../dashboard/useActions';
import type { WidgetProps } from '../types';
import { friendly } from '../util';

/** A camera as a card of its own. A tap opens the live view unless the card says otherwise. */
export function CameraTile({ entity, actions, name }: WidgetProps) {
  const id = entity.entity_id;
  const { openSheet } = useDashboard();
  const onTap = useTapHandler(id, actions, () => openSheet(id));
  const cam = useMemo(() => ({ ...loneCamera(entity), ...(name && { name, short: name }) }), [id, name, friendly(entity)]); // eslint-disable-line react-hooks/exhaustive-deps
  return <CameraPicture cam={cam} onOpen={onTap} />;
}
