import { useCallback, useEffect, useState } from 'react';
import type { LivePlayer } from './live';

type AppleVideo = HTMLVideoElement & { webkitSupportsFullscreen?: boolean; webkitEnterFullscreen?: () => void };

/**
 * Real full screen where the browser has it. Where it does not (the phone apps), the
 * picture fills the panel instead. An iPhone's browser only offers its own video player.
 */
export function useFullscreen(el: HTMLElement | null, player: { current?: LivePlayer }) {
  const [full, setFull] = useState<'' | 'screen' | 'panel'>('');

  useEffect(() => {
    if (!el) return;
    const on = () => {
      const here = (el.getRootNode() as Document | ShadowRoot).fullscreenElement === el;
      setFull((f) => (here ? 'screen' : f === 'screen' ? '' : f));
    };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, [el]);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    setFull('');
  }, []);

  const enter = useCallback(() => {
    player.current?.expectHidden();
    const video = player.current?.video as AppleVideo | undefined;
    if (document.fullscreenEnabled && el?.requestFullscreen) el.requestFullscreen().catch(() => setFull('panel'));
    else if (video?.webkitSupportsFullscreen && /iPhone.*Safari\//.test(navigator.userAgent)) {
      try { video.webkitEnterFullscreen?.(); } catch { setFull('panel'); }
    } else setFull('panel');
  }, [el, player]);

  // Escape leaves the full picture first. The sheet listens on `document`, so this has to be earlier.
  useEffect(() => {
    if (full !== 'panel') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setFull('');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [full]);

  return { full: full !== '', filling: full === 'panel', enter, exit };
}
