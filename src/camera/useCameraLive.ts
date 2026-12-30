import { useCallback, useEffect, useRef, useState } from 'react';
import { useHassSource } from '../hass/context';
import { LivePlayer, type LiveState } from './live';

const START: LiveState = { phase: 'connecting', hasAudio: false, muted: true };

/**
 * Plays a camera inside `host` for as long as `active` is true. Put nothing else in that
 * element: the player adds and removes its own video there.
 */
export function useCameraLive(id: string, active: boolean) {
  const source = useHassSource();
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [state, setState] = useState(START);
  const player = useRef<LivePlayer>(undefined);

  useEffect(() => {
    if (!host || !active) return;
    setState(START);
    const p = (player.current = new LivePlayer(source, id, host, setState));
    return () => { p.close(); if (player.current === p) player.current = undefined; };
  }, [source, id, active, host]);

  return {
    ...state,
    hostRef: setHost,
    toggleSound: useCallback(() => player.current?.toggleSound(), []),
    retry: useCallback(() => player.current?.retry(), []),
    resume: useCallback(() => player.current?.resume(), []),
    player,
  };
}
