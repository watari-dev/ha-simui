import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Page } from '../dashboard/pageTabs';
import { useDashboard } from '../dashboard/store';
import { DoorsCard } from './DoorsCard';
import { LeaveWall, Say, Weather } from './Header';
import type { HomeModel } from './model';
import { lightsOf, roomsOf } from './now';
import { RoomTiles } from './RoomTiles';
import { Scenes } from './Scenes';
import { SideScroll } from './SideScroll';
import { AllOff } from './useAllOff';
import { useShort } from './useShort';

const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, o);
const CLOCK = part({ hour: 'numeric', minute: '2-digit' });
const DAY = part({ weekday: 'long', day: 'numeric', month: 'long' });

function Clock({ weather }: { weather: string | null }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setTimeout(() => setNow(new Date()), 60_050 - (Date.now() % 60_000));
    return () => window.clearTimeout(t);
  }, [now]);
  // The size says it is a clock; "am" beside it only makes it smaller.
  const time = CLOCK.formatToParts(now).filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  return (
    <div className="sh-clock">
      <time dateTime={now.toISOString()}>{time}</time>
      <p>{DAY.format(now)}{weather && <Weather id={weather} />}</p>
    </div>
  );
}

/** Home on a wall: read from across the room at the left, touched at arm's length at the right. */
export function Wall({ model, tabs, children }: { model: HomeModel; tabs: Page[]; children?: ReactNode }) {
  const { config, openRoom, openCategory, openSheet, goHome } = useDashboard();
  const short = useShort();
  const lights = useMemo(() => roomsOf(model).flatMap(lightsOf), [model]);
  return (
    <div className="sh-wall">
      <div>
        <Clock weather={model.weather} />
        <Say model={model} />
        <div className="sh-wallfoot">
          <DoorsCard model={model} most={short ? 2 : 3} onAll={() => openCategory('security')} onOpen={openSheet} />
          <div className="sh-wallkeys"><AllOff lines={lights} label="All lights off" /><Scenes chosen={config?.homeScenes} only="night" /></div>
        </div>
      </div>
      <div>
        <nav className="sh-tabs" aria-label="Pages">
          <SideScroll at={`home ${tabs.length}`}>
            {tabs.map((t) => <button key={t.id} type="button" aria-current={t.id === 'home' ? 'page' : undefined} onClick={() => (t.id === 'home' ? goHome() : openCategory(t.id))}>{t.name}</button>)}
          </SideScroll>
          <LeaveWall />
        </nav>
        <RoomTiles model={model} onOpen={openRoom} wall />
        {children}
      </div>
    </div>
  );
}
