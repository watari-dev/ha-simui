import { useEffect, useMemo } from 'react';
import type { ContextMenuItem } from '../components/ContextMenu';
import { useEntityKeys, useHassSource } from '../hass/context';
import { useFrame } from '../home/frameContext';
import { useTheme } from '../home/theme';
import { TABS, type HomeModel } from '../home/model';
import { useKioskOptional } from './kioskMode';
import { pathOf } from './navigation';
import { usePageRoute } from './page';
import { presentCategories } from './presets/present';
import { useDashboard } from './store';

export interface Page { id: string; name: string }

const KINDS: [string, string][] = [['lights', 'Lights'], ['climate', 'Climate'], ['blinds', 'Blinds'], ['media', 'Media'], ['security', 'Security']];
const OTHERS: [string, string][] = [['sensors', 'Sensors'], ['scenes', 'Scenes'], ['server', 'System']];

export const pageName = (id: string): string => [...KINDS, ['power', 'Energy'], ['switches', 'Switches'], ...OTHERS].find((p) => p[0] === id)?.[1] ?? id;

/** Looking through every entity once is enough for the frame and each page in it. */
const made = new WeakMap<HomeModel, { keys: number; pages: { top: Page[]; rest: Page[] } }>();

/** The pages this home has something for: the ones at the top, and the rarer ones behind More. */
export function usePages(model: HomeModel | null): { top: Page[]; rest: Page[] } {
  const source = useHassSource();
  const keys = useEntityKeys();
  return useMemo(() => {
    const had = model && made.get(model);
    if (had && had.keys === keys) return had.pages;
    const present = presentCategories(source.getStates());
    const kinds = new Set([
      ...model?.house ?? [], ...model?.floors.flatMap((f) => [...f.climate, ...f.rooms.filter((r) => !r.aside).flatMap((r) => r.lines)]) ?? [],
    ].map((l) => l.kind));
    const has = (id: string) => TABS[id].some((k) => kinds.has(k)) || (id === 'security' && (kinds.has('alarm') || !!model?.cameras.length));
    const page = ([id]: [string, string]): Page => ({ id, name: pageName(id) });
    const pages = {
      top: [...KINDS.filter(([id]) => has(id)).map(page), ...(present.includes('power') ? [{ id: 'power', name: 'Energy' }] : [])],
      rest: [...(has('switches') ? [{ id: 'switches', name: 'Switches' }] : []), ...OTHERS.filter(([id]) => present.includes(id)).map(page)],
    };
    if (model) made.set(model, { keys, pages });
    return pages;
  }, [model, keys, source]);
}

/**
 * The tabs and the More menu of a page. `page` is the open one, or null in a room. `own` is what
 * only this page offers. On a phone the same things are in the bar at the bottom.
 */
export function usePageTabs(model: HomeModel | null, page: string | null, own: ContextMenuItem[]): { tabs: Page[]; more: ContextMenuItem[] } {
  const { top, rest } = usePages(model);
  const { openCategory } = useDashboard();
  const at = pathOf(usePageRoute());
  const { enter } = useKioskOptional();
  const { dark, toggle } = useTheme();
  const frame = useFrame();
  useEffect(() => {
    const all = frame.own.current;
    all.set(at, own);
    return () => { if (all.get(at) === own) all.delete(at); };
  });
  // Home is in the list when the list is there.
  const tabs: Page[] = [...(frame.list ? [] : [{ id: 'home', name: 'Home' }]), ...top];
  if (page && page !== 'home' && !tabs.some((t) => t.id === page)) tabs.push({ id: page, name: pageName(page) });
  return {
    tabs,
    more: [
      ...rest.map((p) => ({ label: p.name, onClick: () => openCategory(p.id) })),
      ...own.map((item, i) => ({ ...item, separator: i === 0 && rest.length > 0 })),
      { label: dark ? 'Light colours' : 'Dark colours', onClick: toggle, separator: true },
      { label: 'Wall tablet mode', onClick: enter },
    ],
  };
}
