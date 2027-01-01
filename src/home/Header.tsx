import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ChevronLeft, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Ellipsis, Menu, Minimize2, Moon, Search, Sun, Wind,
} from 'lucide-react';
import { useAggregate, useEntity, useEntityKeys, useHassSource } from '../hass/context';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { useKioskOptional } from '../dashboard/kioskMode';
import type { Page } from '../dashboard/pageTabs';
import { useDashboard } from '../dashboard/store';
import { friendly, prettyState } from '../util';
import { useFrame } from './frameContext';
import { indoors, peopleWords } from './now';
import { watched, type HomeModel } from './model';
import { SideScroll } from './SideScroll';
import { headline } from './status';

const SKY: Record<string, typeof Cloud> = {
  'clear-night': Moon, cloudy: Cloud, fog: CloudFog, hail: CloudSnow, lightning: CloudLightning, 'lightning-rainy': CloudLightning,
  partlycloudy: CloudSun, pouring: CloudRain, rainy: CloudDrizzle, snowy: CloudSnow, 'snowy-rainy': CloudSnow, sunny: Sun, windy: Wind,
  'windy-variant': Wind,
};
const SKY_WORD: Record<string, string> = { partlycloudy: 'Partly cloudy', 'clear-night': 'Clear', 'lightning-rainy': 'Storm', lightning: 'Storm', 'windy-variant': 'Windy' };

export function Weather({ id }: { id: string }) {
  const { openSheet } = useDashboard();
  const e = useEntity(id);
  if (!e || e.state === 'unavailable' || e.state === 'unknown') return null;
  const Icon = SKY[e.state] ?? CloudMoon;
  const t = Number(e.attributes.temperature);
  const known = Number.isFinite(t) && e.attributes.temperature != null;
  const word = SKY_WORD[e.state] ?? prettyState(e.state);
  return (
    <button type="button" className="sh-wx" title={`Outside: ${word}`} onClick={() => openSheet(id)}>
      <Icon size={19} strokeWidth={1.9} role="img" aria-label={word} />
      {known ? `${Math.round(t)}°` : word}
    </button>
  );
}

/** Who is home: a round letter each, and the same in words. */
function People() {
  const source = useHassSource();
  const keys = useEntityKeys();
  const ids = useMemo(() => Object.keys(source.getStates()).filter((id) => id.startsWith('person.')), [keys, source]); // eslint-disable-line react-hooks/exhaustive-deps
  const said = useAggregate((s) => {
    const all = ids.map((id) => s[id]).filter(Boolean);
    return [peopleWords(all), ...all.slice(0, 4).map((e) => `${e.state === 'home' ? 1 : 0}${friendly(e).charAt(0).toUpperCase()}`)].join('\n');
  }, ids);
  const [words, ...faces] = said.split('\n');
  if (!words) return null;
  return (
    <span className="sh-people">
      <span aria-hidden>{faces.map((f, i) => <i key={i} className={f[0] === '1' ? '' : 'is-out'}>{f.slice(1)}</i>)}</span>
      <b>{words}</b>
    </span>
  );
}

function hello(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** What is going on at home, in one sentence and a half. */
export function Say({ model }: { model: HomeModel }) {
  const deps = useMemo(
    () => [
      ...model.house.flatMap(watched),
      ...model.floors.flatMap((f) => f.rooms.flatMap((r) => [...r.lines.flatMap(watched), ...r.temperatures])),
      ...model.watch.smoke, ...model.watch.heard, ...model.watch.water, ...model.watch.alarms, ...model.watch.people,
    ],
    [model],
  );
  const [first, second, hot] = useAggregate((s) => {
    const [a, b, c] = headline(model, s, hello()).split('\n');
    // Few words: they are large. How warm it is stands on its own, unless there is nothing else to say.
    const t = b ? null : indoors(model, s);
    return [a, t === null ? b : `${t}° inside.`, c ?? ''].join('\n');
  }, deps).split('\n');
  return <h1 className={`sh-say${hot ? ' is-hot' : ''}`}>{first}{second && <span>{second}</span>}</h1>;
}

/** The way out of wall tablet mode, small and quiet beside the tabs, where it covers nothing. */
export function LeaveWall() {
  const { enabled, exit } = useKioskOptional();
  return enabled ? <button type="button" className="sh-rb sh-leave" aria-label="Leave wall tablet mode" title="Leave wall tablet mode" onClick={exit}><Minimize2 size={17} /></button> : null;
}

/** The Home Assistant menu button, shown only where Home Assistant hides its own sidebar. */
const HaMenu = () => (
  <button
    type="button"
    className="sh-rb sh-ha"
    aria-label="Home Assistant menu"
    onClick={(e) => e.currentTarget.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true }))}
  ><Menu size={18} /></button>
);

/** The strip that stays at the top: pages at the left, people and weather at the right. */
function Bar({ model, tabs, tab, more }: { model: HomeModel; tabs: Page[]; tab: string | null; more: ContextMenuItem[] }) {
  const { goHome, openCategory } = useDashboard();
  const { enabled: kiosk } = useKioskOptional();
  const frame = useFrame();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const shut = useRef(false);
  return (
    <div className="sh-bar">
      {!kiosk && <HaMenu />}
      {!frame.bar && (
        <nav className="sh-tabs" aria-label="Pages">
          <SideScroll at={`${tab} ${tabs.length}`}>
            {tabs.map((t) => (
              <button key={t.id} type="button" aria-current={t.id === tab ? 'page' : undefined} onClick={() => (t.id === 'home' ? goHome() : openCategory(t.id))}>{t.name}</button>
            ))}
          </SideScroll>
          {!kiosk && (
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
          )}
        </nav>
      )}
      <span className="sh-gap" />
      {!kiosk && <People />}
      {model.weather && <Weather id={model.weather} />}
      {!kiosk && !frame.list && <button type="button" className="sh-rb" aria-label="Find a room or device" onClick={frame.find}><Search size={17} /></button>}
      <LeaveWall />
      {menu && <ContextMenu items={more} x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}
    </div>
  );
}

export function Header({ model, title, say, back, action, tabs, tab, more }: {
  model: HomeModel;
  /** The page's name, instead of the sentence about the home. */
  title?: string;
  /** One quieter line under the name. */
  say?: string;
  /** A way back to Home, where no list offers one. */
  back?: boolean;
  /** What the whole page can do at once: "All off". */
  action?: ReactNode;
  tabs: Page[];
  tab: string | null;
  more: ContextMenuItem[];
}) {
  const frame = useFrame();
  const { goHome } = useDashboard();
  return (
    <>
      <Bar model={model} tabs={tabs} tab={tab} more={more} />
      <header className="sh-head">
        {back && !frame.list && <button type="button" className="sh-rb" aria-label="Back to Home" onClick={goHome}><ChevronLeft size={20} /></button>}
        {title === undefined ? <Say model={model} /> : <h1 className="sh-say is-title">{title}{say && <span>{say}</span>}</h1>}
        {action}
      </header>
    </>
  );
}
