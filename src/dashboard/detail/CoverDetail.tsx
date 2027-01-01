import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { HassEntity } from '../../types';
import { domainOf } from '../../util';
import { Slide } from '../../components/Slide';
import { useAct } from '../../components/useAct';
import { CoverScene } from './scenes';
import { Body, Headline, Line, Slider } from './parts';
import { useGuarded } from '../rows/useGuarded';
import { useGuesses } from '../../home/useGuesses';
import { can, isGone, stateWords } from './words';

const FEAT = { OPEN: 1, CLOSE: 2, POSITION: 4, STOP: 8, OPEN_TILT: 16, CLOSE_TILT: 32, STOP_TILT: 64, TILT: 128 };
const OMIT = ['current_position', 'current_tilt_position', 'is_closed'];
const openWords = (p: number) => (p >= 100 ? 'Open' : p <= 0 ? 'Closed' : `${p}% open`);

/** Blinds, curtains, windows, garage doors, gates and valves. */
export function CoverDetail({ e, ids }: { e: HassEntity; ids?: string[] }) {
  const { act, problem } = useAct(ids ?? e.entity_id);
  const domain = domainOf(e.entity_id);
  const valve = domain === 'valve';
  const pos = e.attributes.current_position == null ? null : Number(e.attributes.current_position);
  const shut = e.state === 'closed' || e.state === 'closing';
  const moving = e.state === 'opening' || e.state === 'closing';
  const [live, setLive] = useState<number | null>(null);
  const care = useGuarded(ids ?? e.entity_id);
  const open = live ?? pos ?? (shut ? 0 : 100);
  // Not known, or a motor that cannot report: offer both ways.
  const guessed = useGuesses(ids ?? [e.entity_id]);
  const unsure = e.state === 'unknown' || guessed;
  const words = guessed && !moving && !isGone(e) ? 'Open or shut' : live !== null ? openWords(live) : moving || isGone(e) || pos === null || e.state === 'unknown' ? stateWords(e) : openWords(pos);
  const send = (what: 'open' | 'close' | 'stop') => act(`${domain}.${what}_${valve ? 'valve' : 'cover'}`);
  const move = (p: number) => act(`${domain}.set_${valve ? 'valve' : 'cover'}_position`, { position: p });
  const slides = can(e, FEAT.POSITION) && pos !== null && !guessed;

  return (
    <Body e={e} problem={problem} more={{ omit: OMIT, noHistory: !!ids, noChanges: !!ids }}>
      <Headline e={e} words={words} sub={guessed ? 'Its motor does not say which' : undefined} />
      {!isGone(e) && !valve && !guessed && <CoverScene e={e} open={open} />}
      {!isGone(e) && (care
        ? <Careful e={e} slides={slides} pos={pos} shut={shut} moving={moving} unsure={unsure} onLive={setLive} send={send} move={move} />
        : (
          <>
            {slides && <Slider label="How far open" value={pos} text={openWords} atEnd onLive={setLive} onSet={move} />}
            <div className="sd-buttons">
              {can(e, FEAT.OPEN) && <button type="button" className="sh-pill" disabled={!unsure && !moving && open >= 100} onClick={() => void send('open')}>Open</button>}
              {can(e, FEAT.STOP) && <button type="button" className="sh-pill" onClick={() => void send('stop')}>Stop</button>}
              {can(e, FEAT.CLOSE) && <button type="button" className="sh-pill" disabled={!unsure && !moving && open <= 0} onClick={() => void send('close')}>Close</button>}
            </div>
          </>
        ))}
      {!isGone(e) && !valve && !guessed && !/blackout|roller|curtain|awning|sheer/i.test(String(e.attributes.friendly_name ?? '')) && <Tilt e={e} act={act} />}
    </Body>
  );
}

/** Garage doors, gates, doors and valves: every move takes a slide or two presses. Stop takes one. */
function Careful({ e, slides, pos, shut, moving, unsure, onLive, send, move }: {
  e: HassEntity; slides: boolean; pos: number | null; shut: boolean; moving: boolean; unsure: boolean;
  onLive: (v: number | null) => void;
  send: (what: 'open' | 'close' | 'stop') => Promise<boolean>;
  move: (p: number) => Promise<boolean>;
}) {
  const [want, setWant] = useState<number | null>(null);
  const name = String(e.attributes.friendly_name ?? 'door');
  const bolt = (what: 'open' | 'close') => can(e, what === 'open' ? FEAT.OPEN : FEAT.CLOSE) && (
    <Slide
      key={what}
      name={`${what === 'open' ? 'Open' : 'Close'} ${name}`}
      words={`Slide to ${what}`}
      again={`Tap again to ${what}`}
      side={what === 'open' ? 'left' : 'right'}
      icon={what === 'open' ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
      hot={what === 'close' && !shut && domainOf(e.entity_id) !== 'valve'}
      onAct={() => void send(what)}
    />
  );
  const part = want !== null && want !== pos ? want : null;
  return (
    <>
      {slides && (
        <Slider label="How far open" value={want ?? pos ?? 0} text={openWords} atEnd onLive={onLive} onSet={(v) => { setWant(v); onLive(null); }} />
      )}
      {part !== null ? (
        <Slide
          name={`Move ${name}: ${openWords(part)}`}
          words={part <= 0 ? 'Slide to close' : part >= 100 ? 'Slide to open' : `Slide to set ${openWords(part)}`}
          again="Tap again to move"
          icon={<ChevronRight size={20} />}
          onAct={() => { void move(part); setWant(null); }}
        />
      ) : moving && can(e, FEAT.STOP)
        ? <div className="sd-buttons"><button type="button" className="sh-pill is-big" onClick={() => void send('stop')}>Stop</button></div>
        : unsure ? <>{bolt('open')}{bolt('close')}</> : bolt(shut ? 'open' : 'close')}
    </>
  );
}

function Tilt({ e, act }: { e: HassEntity; act: (s: string, d?: Record<string, unknown>) => Promise<boolean> }) {
  const tilt = e.attributes.current_tilt_position;
  if (can(e, FEAT.TILT) && tilt != null) {
    return <Slider name="Slats" label="Slats" value={Number(tilt)} text={openWords} atEnd onSet={(v) => act('cover.set_cover_tilt_position', { tilt_position: v })} />;
  }
  if (!can(e, FEAT.OPEN_TILT) && !can(e, FEAT.CLOSE_TILT)) return null;
  return (
    <Line name="Slats">
      <div className="sh-pair">
        {can(e, FEAT.OPEN_TILT) && <button type="button" className="sh-rb" aria-label="Open the slats" onClick={() => void act('cover.open_cover_tilt')}><ChevronUp size={18} /></button>}
        {can(e, FEAT.CLOSE_TILT) && <button type="button" className="sh-rb" aria-label="Close the slats" onClick={() => void act('cover.close_cover_tilt')}><ChevronDown size={18} /></button>}
      </div>
    </Line>
  );
}
