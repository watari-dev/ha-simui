import { useSyncExternalStore } from 'react';

const SHORT = '(max-height: 819px)';
const watch = (f: () => void) => { const q = window.matchMedia(SHORT); q.addEventListener('change', f); return () => q.removeEventListener('change', f); };
/** A small laptop: a little less of everything, so Home still is one screen. */
export const useShort = () => useSyncExternalStore(watch, () => window.matchMedia(SHORT).matches);
