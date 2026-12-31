import { useMemo, useState, type RefObject } from 'react';
import {
  Activity, Blinds, ChevronRight, Ellipsis, House, Lightbulb, Moon, Server, Shield, SlidersHorizontal, Sparkles, Speaker, Thermometer, ToggleRight, Zap, type LucideIcon,
} from 'lucide-react';
import { Sheet } from '../components/Sheet';
import type { ContextMenuItem } from '../components/ContextMenu';
import { useKioskOptional } from '../dashboard/kioskMode';
import type { Page } from '../dashboard/pageTabs';
import { useDashboard, useIsOpen, useRoute } from '../dashboard/store';
import { MORE, pathOf } from '../dashboard/navigation';
import { useAggregate } from '../hass/context';
import { idsOf, openness, placed, tabSay } from './now';
import type { HomeModel } from './model';
import { Toggle } from './Row';
import { useTheme } from './theme';

const ICONS: Record<string, LucideIcon> = {
  home: House, lights: Lightbulb, climate: Thermometer, security: Shield, blinds: Blinds, media: Speaker, power: Zap, switches: ToggleRight,
  sensors: Activity, scenes: Sparkles, server: Server,
};
/** The three beside Home, best first. A home without one of them gets the next. */
const FIRST = ['lights', 'climate', 'security', 'media', 'blinds', 'power'];

/** The pages, under the thumb. It sticks to the bottom instead of floating: Home Assistant moves floating things. */
export function BottomBar({ model, top, rest, own }: { model: HomeModel; top: Page[]; rest: Page[]; own: RefObject<Map<string, ContextMenuItem[]>> }) {
  const { goHome, openCategory, openSheet, closeSheet } = useDashboard();
  const route = useRoute();
  const open = useIsOpen(MORE);
  const here = route.kind === 'category' ? route.id : 'home';
  const beside = useMemo(() => FIRST.flatMap((id) => top.find((p) => p.id === id) ?? []).slice(0, 3), [top]);
  const others = useMemo(() => [...top.filter((p) => !beside.includes(p)), ...rest], [top, rest, beside]);
  const ways = useMemo(() => placed(model, ['lock', 'garage'], 'all'), [model]);
  const hot = useAggregate((s) => ways.some((p) => openness(p, s) < 2), useMemo(() => idsOf(ways), [ways]));
  const inBar = here === 'home' || beside.some((p) => p.id === here);

  return (
    <>
      <nav className="sh sh-bottom" aria-label="Pages">
        {[{ id: 'home', name: 'Home' }, ...beside].map((p) => {
          const Icon = ICONS[p.id];
          return (
            <button key={p.id} type="button" aria-current={p.id === here ? 'page' : undefined} onClick={() => (p.id === 'home' ? goHome() : openCategory(p.id))}>
              <span className={p.id === 'security' && hot ? 'is-hot' : undefined}><Icon size={20} aria-hidden /></span>{p.name}
              {p.id === 'security' && hot && <span className="simui-sr-only">, something is open</span>}
            </button>
          );
        })}
        <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-current={inBar ? undefined : 'page'} onClick={() => openSheet(MORE)}>
          <span><Ellipsis size={20} aria-hidden /></span>More
        </button>
      </nav>
      <Sheet open={open} title="More" onClose={closeSheet}>
        <More model={model} pages={others} own={own.current.get(pathOf(route)) ?? []} onDone={() => closeSheet(MORE)} />
      </Sheet>
    </>
  );
}

/** "Playing in Living Room." has to fit half a phone: "Living Room". */
const brief = (say: string) => {
  const s = say.replace(/^Playing in /, '').replace(/[.,].*$/, '').replace(/^.+ and .+$/, 'Two rooms');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function More({ model, pages, own, onDone }: { model: HomeModel; pages: Page[]; own: ContextMenuItem[]; onDone: () => void }) {
  const { openCategory } = useDashboard();
  const { enter } = useKioskOptional();
  const { dark, toggle } = useTheme();
  const words = useAggregate((s) => pages.map((p) => brief(tabSay(p.id, model, s))).join('\n')).split('\n');
  const [mine] = useState(own); // settled when the sheet opens
  const items: ContextMenuItem[] = [...mine, { label: 'Wall tablet mode', onClick: enter }];
  return (
    <div className="sh sh-more">
      <div className="sh-tiles">
        {pages.map((p, i) => {
          const Icon = ICONS[p.id] ?? Activity;
          return (
            <button key={p.id} type="button" className="sh-tile" onClick={() => openCategory(p.id)}>
              <span className="sh-disc"><Icon size={19} aria-hidden /></span>
              <span className="sh-tilename"><b>{p.name}</b>{words[i] && <small>{words[i]}</small>}</span>
            </button>
          );
        })}
      </div>
      <div className="sh-setting"><Moon size={18} aria-hidden /><b>Dark colours</b><Toggle on={dark} label="Dark colours" onToggle={toggle} /></div>
      {items.map((it) => (
        <button key={it.label} type="button" className="sh-setting" onClick={() => { it.onClick(); onDone(); }}>
          <SlidersHorizontal size={18} aria-hidden /><b>{it.label}</b><ChevronRight size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}
