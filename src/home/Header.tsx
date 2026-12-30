import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Ellipsis, Menu, Moon, Sun, Wind,
} from 'lucide-react';
import { useAggregate, useEntity } from '../hass/context';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { prettyState } from '../util';
import type { HomeModel } from './model';
import { headline } from './status';
import { useTheme } from './theme';

const SKY: Record<string, typeof Cloud> = {
  'clear-night': Moon, cloudy: Cloud, fog: CloudFog, hail: CloudSnow, lightning: CloudLightning, 'lightning-rainy': CloudLightning,
  partlycloudy: CloudSun, pouring: CloudRain, rainy: CloudDrizzle, snowy: CloudSnow, 'snowy-rainy': CloudSnow, sunny: Sun, windy: Wind,
  'windy-variant': Wind,
};
const SKY_WORD: Record<string, string> = { partlycloudy: 'Partly cloudy', 'clear-night': 'Clear', 'lightning-rainy': 'Storm', lightning: 'Storm', 'windy-variant': 'Windy' };

function Weather({ id }: { id: string }) {
  const e = useEntity(id);
  if (!e || e.state === 'unavailable' || e.state === 'unknown') return <span />;
  const Icon = SKY[e.state] ?? CloudMoon;
  const t = Number(e.attributes.temperature);
  return (
    <span className="sh-wx">
      <Icon size={19} strokeWidth={1.9} aria-hidden />
      {Number.isFinite(t) && e.attributes.temperature != null ? `${Math.round(t)}° ` : ''}{SKY_WORD[e.state] ?? prettyState(e.state)}
    </span>
  );
}

function hello(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** What is going on at home, in one sentence and a half. */
function Say({ model }: { model: HomeModel }) {
  const deps = useMemo(
    () => [
      ...model.house.flatMap((l) => l.ids),
      ...model.floors.flatMap((f) => f.rooms.flatMap((r) => r.lines.flatMap((l) => l.ids))),
      ...model.watch.smoke, ...model.watch.water, ...model.watch.alarms,
    ],
    [model],
  );
  const [first, second, hot] = useAggregate((s) => headline(model, s, hello()), deps).split('\n');
  return <h1 className={`sh-say${hot ? ' is-hot' : ''}`}>{first}{second && <span>{second}</span>}</h1>;
}

export interface Tab { id: string; name: string }

export function Header({ model, title, tabs, tab, more, onTab }: {
  model: HomeModel;
  /** Named page (a room) instead of the sentence. */
  title?: React.ReactNode;
  tabs: Tab[];
  tab: string;
  more: ContextMenuItem[];
  onTab: (id: string) => void;
}) {
  const { dark, toggle } = useTheme();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const shut = useRef(false);
  // On a phone the tabs scroll: fade the edge while there is more, and keep the open one in view.
  const strip = useRef<HTMLDivElement>(null);
  const [rest, setRest] = useState(false);
  const measure = () => {
    const el = strip.current;
    if (el) setRest(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const at = el.querySelector<HTMLElement>('[aria-current]');
    if (at) el.scrollLeft = at.offsetLeft - el.offsetLeft - (el.clientWidth - at.offsetWidth) / 2;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab, tabs.length]);
  return (
    <header className="sh-top">
      <div className="sh-bar">
        <button
          type="button"
          className="sh-rb sh-ha"
          aria-label="Home Assistant menu"
          onClick={(e) => e.currentTarget.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true }))}
        ><Menu size={18} /></button>
        {model.weather ? <Weather id={model.weather} /> : <span />}
        <button type="button" className="sh-mode" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={toggle} />
      </div>
      {title ?? <Say model={model} />}
      <nav className="sh-tabs" aria-label="Pages">
        <div ref={strip} className={rest ? 'has-more' : undefined} onScroll={measure}>
          {tabs.map((t) => (
            <button key={t.id} type="button" aria-current={t.id === tab ? 'page' : undefined} onClick={() => onTab(t.id)}>{t.name}</button>
          ))}
        </div>
        <button
          type="button"
          className="sh-rb"
          aria-label="More"
          aria-haspopup="menu"
          aria-expanded={!!menu}
          // The press that closes the menu is followed by a click here: that one must not open it again.
          onPointerDown={() => { shut.current = !!menu; }}
          onClick={(e) => {
            if (shut.current) { shut.current = false; return; }
            const r = e.currentTarget.getBoundingClientRect();
            setMenu({ x: r.right - 220, y: r.bottom + 6 });
          }}
        ><Ellipsis size={18} /></button>
      </nav>
      {menu && <ContextMenu items={more} x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}
    </header>
  );
}
