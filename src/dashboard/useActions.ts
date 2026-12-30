import { useCallback } from 'react';
import { useCallService, useHassSource } from '../hass/context';
import type { ActionMap } from '../editor/types';
import { runAction, type HassAction } from '../widgets/tileContract';
import { isRisky } from './rows/guard';
import { useDashboard } from './store';

/**
 * Runs what a tap was set up to do: call a service, go to a page, open a sheet. Every tap
 * passes here, so this is where one that could let somebody in opens the sheet instead.
 */
export function useActions() {
  const callService = useCallService();
  const source = useHassSource();
  const { navigate, openSheet } = useDashboard();
  return useCallback((action: HassAction, entityId?: string) => {
    const safe: HassAction = isRisky(action, entityId, source.getStates()) ? { action: 'more-info' } : action;
    runAction(safe, { callService, entityId, navigate, openSheet });
  }, [callService, source, navigate, openSheet]);
}

/** The tap somebody set for a card, or what that card does by itself. */
export function useTapHandler(entityId: string, actions: ActionMap | undefined, fallback?: () => void): (() => void) | undefined {
  const run = useActions();
  const tap = actions?.tap;
  return tap ? () => run(tap, entityId) : fallback;
}
