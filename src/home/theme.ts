import { useCallback, useSyncExternalStore } from 'react';
import { useHassSource } from '../hass/context';

// Light or dark follows Home Assistant. The switch at the top overrides it on this
// device; choosing what Home Assistant already shows hands control back to it.

const KEY = 'simui:theme';
type Choice = 'light' | 'dark' | null;

const read = (): Choice => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch { return null; }
};
let choice: Choice = read();
const listeners = new Set<() => void>();

const query = window.matchMedia?.('(prefers-color-scheme: light)');
const system = () => query;

export function useTheme(): { dark: boolean; toggle: () => void } {
  const source = useHassSource();
  const subscribe = useCallback((f: () => void) => {
    listeners.add(f);
    const off = source.subscribe(f);
    system()?.addEventListener('change', f);
    return () => { listeners.delete(f); off(); system()?.removeEventListener('change', f); };
  }, [source]);
  const auto = () => source.isDark?.() ?? !system()?.matches;
  const dark = useSyncExternalStore(subscribe, () => (choice ? choice === 'dark' : auto()));

  const toggle = () => {
    const next: Choice = dark ? 'light' : 'dark';
    choice = (next === 'dark') === auto() ? null : next;
    try {
      if (choice) localStorage.setItem(KEY, choice); else localStorage.removeItem(KEY);
    } catch { /* private window: it still holds for this visit */ }
    listeners.forEach((f) => f());
  };
  return { dark, toggle };
}
