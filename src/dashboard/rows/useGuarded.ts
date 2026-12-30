import { useMemo } from 'react';
import { useEntityKeys, useHassSource } from '../../hass/context';
import { isGuarded } from './guard';

/** Whether this device needs a slide or a second tap. Asked again when a group gets members: offline, it lists none. */
export function useGuarded(ids: string | readonly string[]): boolean {
  const source = useHassSource();
  const keys = useEntityKeys();
  const key = typeof ids === 'string' ? ids : ids.join();
  return useMemo(() => key.split(',').some((id) => isGuarded(id, source.getStates())), [key, keys, source]); // eslint-disable-line react-hooks/exhaustive-deps
}
