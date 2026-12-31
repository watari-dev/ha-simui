import { memo, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { BigCamera } from '../camera';
import { Turn } from '../components/Turn';
import { useDashboard } from '../dashboard/store';
import { useAggregate, useHassSource } from '../hass/context';
import type { HassEntities } from '../types';
import { alarmWords, idsOf, lightsOf, mainCamera, mainDoors, openness, placed, roomsOf, soundNow, worstAlarm, type Placed } from './now';
import { GlanceLights, useLitRooms } from './GlanceLights';
import { useLinger } from './useLinger';
import { GlanceScenes } from './GlanceScenes';
import { PlaceContext, useHomeActions } from './homeContext';
import { LowBattery } from './LowBattery';
import type { HomeModel, Line } from './model';
import { countWord } from './names';
import { LineRow } from './rows';
import { lower, markOf, saysWhere } from './status';

/**
 * Home, for a home with rooms to spare: what needs you, what is on, and the few things people
 * do every day. It fits one laptop screen. Everything else is one click away, in its room.
 */
export const Glance = memo(function Glance({ model, narrow, children }: {
  model: HomeModel;
  /** One column: a phone, or a small window. */
  narrow: boolean;
  /** The rooms, where no list shows them. */
  children?: ReactNode;
}) {
  const { config, openRoom, openCategory, openSheet } = useDashboard();
  const go = useMemo(() => ({
    lights: () => openCategory('lights'), scenes: () => openCategory('scenes'), security: () => openCategory('security'), switches: () => openCategory('switches'),
  }), [openCategory]);
  const short = useShort();
  const lights = <GlanceLights key="lights" model={model} most={short ? MOST - 1 : MOST} onRoom={openRoom} onAll={go.lights} />;
  const doors = <GlanceDoors key="doors" model={model} onAll={go.security} onOpen={openSheet} />;
  const camera = config?.homeCameras !== 'off' && <GlanceCamera key="camera" model={model} chosen={config?.homeCamera} onOpen={openSheet} />;
  const running = <GlanceRunning key="running" model={model} onAll={go.switches} />;
  const scenes = <GlanceScenes key="scenes" most={short && !narrow ? 2 : 4} chosen={config?.homeScenes} onAll={go.scenes} />;
  const rest = <GlanceRest key="rest" model={model} rows={short ? ROWS - 1 : ROWS} most={short ? MOST - 1 : MOST} onAll={openCategory} />;
  const battery = model.watch.batteries.length > 0 && <LowBattery key="battery" ids={model.watch.batteries} onOpen={openSheet} />;
  if (narrow) return <div className="sh-glance is-one"><div>{doors}{children || lights}<Turn now={false} height={700}>{camera}{scenes}{rest}{running}{battery}</Turn></div></div>; // on a phone those are below the screen
  return (
    <div className="sh-glance">
      <div>{doors}{camera}{running}{scenes}</div>
      <div>{lights}{rest}{battery}</div>
    </div>
  );
});

/** What fits beside the doors and the camera on a laptop. Lights come first, the rest share what is left. */
const ROWS = 7;
/** Rooms with a light on, before "two more". */
const MOST = 5;

const SHORT = '(max-height: 819px)';
const watchShort = (f: () => void) => { const q = window.matchMedia(SHORT); q.addEventListener('change', f); return () => q.removeEventListener('change', f); };
/** A small laptop: one line less of everything, so Home still is one screen. */
export const useShort = () => useSyncExternalStore(watchShort, () => window.matchMedia(SHORT).matches);

/** A device away from its room says which room it is in, unless its name does. */
function PlacedRow({ p }: { p: Placed }) {
  const place = p.room && !saysWhere(p.line.name, p.room.name) ? p.room.name : '';
  // "Bedroom Window" and not "Window": one plain word says too little outside its room.
  const joined = place !== '' && p.line.kind !== 'media' && !p.line.name.includes(' ');
  const line = useMemo(() => (joined ? { ...p.line, name: `${place} ${p.line.name}` } : p.line), [p.line, joined, place]);
  return <PlaceContext.Provider value={joined ? '' : place}><LineRow line={line} /></PlaceContext.Provider>;
}

/** Some of `all`, chosen by a rule that reads states. It changes only when the choice does. */
function useChosen(all: Placed[], rule: (s: HassEntities) => Placed[]): Placed[] {
  const ids = useMemo(() => idsOf(all), [all]);
  const key = useAggregate((s) => rule(s).map((p) => all.indexOf(p)).join(), ids);
  return useMemo(() => (key ? key.split(',').map((i) => all[Number(i)]).filter(Boolean) : []), [key, all]);
}

const DOORS = 4;

/** Open and unlocked first. When all is shut: the front door and the garage. A door just shut stays a minute. */
export function GlanceDoors({ model, most = DOORS, onAll, onOpen }: { model: HomeModel; most?: number; onAll: () => void; onOpen: (id: string) => void }) {
  const all = useMemo(() => placed(model, ['lock', 'garage', 'contact'], 'all'), [model]);
  const ids = useMemo(() => idsOf(all), [all]);
  const at = useAggregate((s) => all.map((p) => openness(p, s)).join(''), ids);
  const recent = useLinger(all.flatMap((_, i) => (Number(at[i]) < 8 ? `${i}:${at[i]}` : [])).join(), all, most);
  const { alarms } = model.watch;
  const alarm = useAggregate((s) => worstAlarm(alarms, s) ?? '', alarms);
  const says = useAggregate((s) => (alarm ? alarmWords(s[alarm]) : ''), [alarm]);
  const shown = recent.length ? recent.slice(0, most) : mainDoors(all).map((p) => all.indexOf(p));

  if (!shown.length && !all.length) {
    // An alarm, and no door that says whether it is open.
    const line = model.house.find((l) => l.ids[0] === alarm);
    return line ? <section className="sh-room"><h2><b>Alarm</b></h2><div className="sh-card"><LineRow line={line} /></div></section> : null;
  }
  const left = all.map((_, i) => i).filter((i) => !shown.includes(i));
  const count = (test: (n: number) => boolean) => left.filter((i) => test(Number(at[i]))).length;
  const [open, shut, gone] = [count((n) => n < 8), count((n) => n === 9), count((n) => n === 8)];
  const rest = [
    open ? `${open} more ${open === 1 ? 'is' : 'are'} open` : '',
    shut ? `${shut} ${shown.length ? 'more ' : ''}${shut === 1 ? 'is' : 'are'} shut` : '',
    gone ? `${gone} offline` : '',
  ].filter(Boolean).join(', ');
  return (
    <section className="sh-room">
      <h2><b>Doors</b>{says && <button type="button" className="sh-link" onClick={() => onOpen(alarm)}>{says}</button>}</h2>
      <div className="sh-card">
        {shown.map((i) => <PlacedRow key={all[i].line.key} p={all[i]} />)}
        {rest && <button type="button" className={`sh-quiet${shown.length ? ' is-in' : ''}`} onClick={onAll}>{rest}</button>}
      </div>
    </section>
  );
}

function GlanceCamera({ model, chosen, onOpen }: { model: HomeModel; chosen?: string; onOpen: (id: string) => void }) {
  const source = useHassSource();
  const { menu } = useHomeActions();
  const alive = useAggregate((s) => model.cameras.filter((c) => s[c.id] && s[c.id].state !== 'unavailable').length);
  const cam = useMemo(() => mainCamera(model.cameras, chosen, source.getStates()), [model, chosen, source, alive]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cam) return null;
  const line: Line = { key: cam.id, kind: 'camera', name: cam.name, ids: [cam.id] };
  return <BigCamera cam={cam} onOpen={() => onOpen(cam.id)} onMenu={(x, y) => menu(x, y, line)} />;
}

/** Heating, sound and energy. A kind with nothing to say takes no room. */
function GlanceRest({ model, rows, most, onAll }: { model: HomeModel; rows: number; most: number; onAll: (tab: string) => void }) {
  const climate = useMemo(() => placed(model, ['climate']), [model]);
  const warm = useChosen(climate, (s) => {
    const on = climate.filter((p) => markOf(p.line, s) === 'a');
    const busy = on.filter((p) => p.line.ids.some((id) => /heating|cooling|drying/.test(String(s[id]?.attributes.hvac_action ?? ''))));
    return busy.length ? busy : (on.length ? on : climate.filter((p) => markOf(p.line, s) === 'i')).slice(0, 1);
  });
  const media = useMemo(() => placed(model, ['media']), [model]);
  const sound = useChosen(media, (s) => { const n = soundNow(media, s); return n.playing.length ? n.playing : n.idle ? [n.idle] : []; });
  const energy = useMemo<Placed[]>(() => model.house.filter((l) => l.kind === 'energy').map((line) => ({ line, room: null })), [model]);
  const known = useChosen(energy, (s) => energy.filter((p) => markOf(p.line, s) !== 'o'));
  // The same rooms as in Lights, so nothing moves in the minute a dark room stays there.
  const rooms = useMemo(() => roomsOf(model).filter((r) => lightsOf(r).length), [model]);
  const left = rows - Math.max(3, Math.min(most, useLitRooms(rooms, most).shown.length));
  const sounds = Math.min(sound.length, left > 2 ? 2 : 1);
  const heats = Math.min(warm.length, Math.max(1, left - sounds));

  return (
    <>
      <Group title="Climate" list={warm} most={heats} more="running" onAll={() => onAll('climate')} />
      <Group title="Sound" list={sound} most={sounds} more="playing" onAll={() => onAll('media')} />
      {left - heats - sounds > 1 && <Group title="Energy" list={known} most={1} more="" onAll={() => onAll('power')} />}
    </>
  );
}

/** The washing machine, the dryer, the robot: here only while they run. */
function GlanceRunning({ model, onAll }: { model: HomeModel; onAll: () => void }) {
  const all = useMemo(() => [...placed(model, ['robot']), ...model.house.filter((l) => l.kind === 'appliance').map((line) => ({ line, room: null }))], [model]);
  const busy = useChosen(all, (s) => all.filter((p) => markOf(p.line, s) === 'a'));
  return <Group title="Running" list={busy} most={3} more="running" onAll={onAll} />;
}

function Group({ title, list, most, more, onAll }: { title: string; list: Placed[]; most: number; more: string; onAll: () => void }) {
  if (!list.length) return null;
  const left = list.length - most;
  return (
    <section className="sh-room">
      <h2><b>{title}</b></h2>
      <div className="sh-card">
        {list.slice(0, most).map((p) => <PlacedRow key={p.line.key} p={p} />)}
        {left > 0 && <button type="button" className="sh-quiet is-in" onClick={onAll}>{countWord(left)} more {left === 1 ? 'is' : 'are'} {lower(more)}</button>}
      </div>
    </section>
  );
}
