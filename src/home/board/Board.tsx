import { memo, useMemo, useState, type ReactNode } from 'react';
import { Turn } from '../../components/Turn';
import { useDashboard } from '../../dashboard/store';
import { useAggregate, useHassSource } from '../../hass/context';
import { isRunning } from '../ac';
import { DoorsCard } from '../DoorsCard';
import { LowBattery } from '../LowBattery';
import type { HomeModel } from '../model';
import { lightsOf, mainCamera, placed, roomsOf, soundNow, type Placed } from '../now';
import { PlacedRow, useChosen } from '../PlacedRow';
import { Scenes } from '../Scenes';
import { markOf } from '../status';
import { useShort } from '../useShort';
import { AirStage, firstAir } from './AirStage';
import { DoorStage } from './DoorStage';
import { LightDeck } from './LightDeck';
import { SoundStage } from './SoundStage';
import './board.css';

/**
 * Home, for a home with rooms to spare: a few large things people look at and press every day. The front door,
 * the air, the lights, the sound and the scenes. It fits one laptop screen. Everything else is one click away.
 */
export const Board = memo(function Board({ model, narrow, children }: {
  model: HomeModel;
  /** One column: a phone, or a small window. */
  narrow: boolean;
  /** The rooms, where no list shows them. */
  children?: ReactNode;
}) {
  const { config, openRoom, openCategory, openSheet } = useDashboard();
  const source = useHassSource();
  const go = useMemo(() => ({ lights: () => openCategory('lights'), scenes: () => openCategory('scenes'), security: () => openCategory('security') }), [openCategory]);
  const short = useShort();

  const wants = config?.homeCameras !== 'off';
  const alive = useAggregate((s) => model.cameras.filter((c) => s[c.id] && s[c.id].state !== 'unavailable').length);
  const cam = useMemo(() => (wants ? mainCamera(model.cameras, config?.homeCamera, source.getStates()) : null), [model, wants, config?.homeCamera, source, alive]); // eslint-disable-line react-hooks/exhaustive-deps
  const climate = useMemo(() => placed(model, ['climate']), [model]);
  // Chosen when the page is made: a thermostat that comes on must not push another one away.
  const [keep] = useState(() => new Map<HomeModel, string | undefined>());
  if (!keep.has(model)) { const was = [...keep.values()].pop(); keep.clear(); keep.set(model, (climate.find((p) => p.line.key === was) ?? firstAir(climate, isRunning, source.getStates()))?.line.key); }
  const air = climate.find((p) => p.line.key === keep.get(model));
  const media = useMemo(() => placed(model, ['media']), [model]);
  const sounds = useChosen(media, (s) => { const n = soundNow(media, s); return n.playing.length ? n.playing : n.idle ? [n.idle] : []; });
  const sound: Placed | undefined = sounds[0];
  const rooms = useMemo(() => roomsOf(model).some((r) => lightsOf(r).length), [model]);

  const door = cam ? <DoorStage key="door" model={model} cam={cam} onAll={go.security} onOpen={openSheet} /> : <DoorsCard key="doors" model={model} onAll={go.security} onOpen={openSheet} />;
  const side = !!air || !!sound;
  // With nothing beside them or above them, the lights have the screen.
  const most = narrow ? 4 : !side && !cam ? (short ? 8 : 12) : short ? 4 : 6;
  const lights = rooms && <LightDeck key="lights" model={model} most={most} onRoom={openRoom} onAll={go.lights} />;
  const scenes = <Scenes key="scenes" chosen={config?.homeScenes} onAll={go.scenes} />;
  const also = <Also key="also" model={model} air={air} sound={sounds[1]} most={narrow ? 6 : 3} />;
  const battery = model.watch.batteries.length > 0 && <LowBattery key="battery" ids={model.watch.batteries} onOpen={openSheet} />;

  if (narrow) {
    const both = !!air && !!sound && !air.line.zones;
    return (
      <div className="sh-board is-one">
        {door}
        {(air || sound) && (
          <div className={both ? 'sh-two' : 'sh-stack'}>
            {air && <AirStage key={air.line.key} model={model} p={air} as={both ? 'square' : 'wide'} />}
            {sound && <SoundStage key={sound.line.key} p={sound} as={both ? 'square' : 'wide'} />}
          </div>
        )}
        {/* On a phone the rest is below the screen. */}
        <Turn now={false} height={900}>{lights}{scenes}{children}{also}{battery}</Turn>
      </div>
    );
  }
  return (
    <div className="sh-board">
      <div className={`sh-boardgrid${cam ? '' : ' is-loose'}${side ? '' : ' is-single'}`}>
        <div>{door}{lights}</div>
        {side && <div>{air && <AirStage key={air.line.key} model={model} p={air} as="dial" />}{sound && <SoundStage key={sound.line.key} p={sound} as="card" />}</div>}
      </div>
      {scenes}
      {also}
      {battery}
    </div>
  );
});

/** What else is going on, as small cards: only while it is. */
function Also({ model, air, sound, most }: { model: HomeModel; air: Placed | undefined; sound: Placed | undefined; most: number }) {
  const all = useMemo<Placed[]>(() => {
    const house = (kind: string) => model.house.filter((l) => l.kind === kind).map((line) => ({ line, room: null }));
    return [...placed(model, ['robot']), ...house('appliance'), ...placed(model, ['climate']).filter((p) => p.line.key !== air?.line.key), ...placed(model, ['fan']).filter((p) => p.line.heater), ...house('energy')];
  }, [model, air]);
  const now = useChosen(all, (s) => all.filter((p) => {
    if (p.line.kind === 'energy') return markOf(p.line, s) !== 'o';
    if (markOf(p.line, s) !== 'a') return false;
    return p.line.kind !== 'climate' || p.line.ids.some((id) => /heating|cooling|drying/.test(String(s[id]?.attributes.hvac_action ?? '')));
  }));
  const shown = [...(sound ? [sound] : []), ...now].slice(0, most);
  if (!shown.length) return null;
  return <section className="sh-also" aria-label="Also">{shown.map((p) => <div key={p.line.key} className="sh-card"><PlacedRow p={p} /></div>)}</section>;
}
