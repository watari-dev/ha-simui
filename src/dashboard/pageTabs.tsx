import { useMemo } from 'react';
import { MonitorPlay } from 'lucide-react';
import type { ContextMenuItem } from '../components/ContextMenu';
import { useEntityKeys, useHassSource } from '../hass/context';
import type { Tab } from '../home/Header';
import { TABS, type HomeModel } from '../home/model';
import { useKioskOptional } from './kioskMode';
import { presentCategories } from './presets/present';
import { useDashboard } from './store';

const NAMES: Record<string, string> = { lights: 'Lights', climate: 'Climate', blinds: 'Blinds', media: 'Media', security: 'Security', switches: 'Switches' };
const PAGES: [string, string][] = [['power', 'Energy'], ['sensors', 'Sensors'], ['scenes', 'Scenes'], ['server', 'System']];

export const pageName = (id: string): string => NAMES[id] ?? PAGES.find((p) => p[0] === id)?.[1] ?? id;

/** The tabs and the More menu of every page. The open page is always among the tabs. `own` is what only this page offers. */
export function usePageTabs(model: HomeModel | null, page: string, own: ContextMenuItem[]): { tabs: Tab[]; more: ContextMenuItem[] } {
  const source = useHassSource();
  const keys = useEntityKeys();
  const { openCategory } = useDashboard();
  const { enter } = useKioskOptional();
  const present = useMemo(() => presentCategories(source.getStates()), [keys, source]);
  const kinds = useMemo(() => new Set([
    ...model?.house ?? [], ...model?.floors.flatMap((f) => [...f.climate, ...f.rooms.filter((r) => !r.aside).flatMap((r) => r.lines)]) ?? [],
  ].map((l) => l.kind)), [model]);
  const has = (id: string) => TABS[id].some((k) => kinds.has(k)) || (id === 'security' && (kinds.has('alarm') || !!model?.cameras.length));

  const tabs: Tab[] = [{ id: 'home', name: 'Rooms' }, ...['lights', 'climate', 'blinds', 'media', 'security'].filter(has).map((id) => ({ id, name: NAMES[id] }))];
  if (!tabs.some((t) => t.id === page)) tabs.push({ id: page, name: pageName(page) });
  const pages: ContextMenuItem[] = [
    ...(has('switches') ? [{ label: 'Switches', onClick: () => openCategory('switches') }] : []),
    ...PAGES.filter(([id]) => present.includes(id)).map(([id, label]) => ({ label, onClick: () => openCategory(id) })),
  ];
  return {
    tabs,
    more: [
      ...pages,
      ...own.map((item, i) => ({ ...item, separator: i === 0 && pages.length > 0 })),
      { label: 'Wall tablet mode', icon: <MonitorPlay size={15} />, onClick: enter },
    ],
  };
}
