import { Siren } from 'lucide-react';
import type { HassEntity } from '../../types';
import { domainOf, friendly, prettyState } from '../../util';
import { ConfirmButton } from '../../components/Controls';
import { Slide } from '../../components/Slide';
import { useAct } from '../../components/useAct';
import { Choice } from '../../components/Controls';
import { useState } from 'react';
import { Body, Headline, Line, Slider, Switch } from './parts';
import { useGuarded } from '../rows/useGuarded';
import { can, dateWords, isGone } from './words';

const SWITCHED = new Set(['switch', 'input_boolean', 'automation', 'group', 'remote']);

/** Switches, and anything simUI has no own sheet for: what it says, and a switch if it has one. */
export function BasicDetail({ e, ids }: { e: HassEntity; ids?: string[] }) {
  const { act, problem } = useAct(ids ?? e.entity_id);
  const domain = domainOf(e.entity_id);
  const on = e.state === 'on';
  // Groups have no service of their own.
  const own = domain === 'group' ? 'homeassistant' : domain;
  const guarded = useGuarded(ids ?? e.entity_id);
  const flip = (v: boolean) => act(`${own}.${v ? 'turn_on' : 'turn_off'}`);
  const flips = SWITCHED.has(domain) && ['on', 'off', 'unknown'].includes(e.state);
  // A strip of the day says nothing about something whose state is a moment.
  const moment = !!dateWords(e.state) || domain === 'event' || domain === 'time';
  return (
    <Body e={e} problem={problem} more={{ omit: ['last_triggered', 'mode', 'current', 'id'], noHistory: !!ids || moment, noChanges: !!ids }}>
      <Headline
        e={e}
        control={flips && (guarded
          ? <ConfirmButton className="sh-pill" name={`Turn ${on ? 'off' : 'on'} ${friendly(e)}`} onConfirm={() => void flip(!on)}>{on ? 'Turn off' : 'Turn on'}</ConfirmButton>
          : <Switch on={on} label="On or off" onSet={flip} />)}
      />
      {domain === 'automation' && !isGone(e) && (
        <Line name="Try it once"><ConfirmButton className="sh-pill" name={`Run ${friendly(e)} now`} onConfirm={() => void act('automation.trigger')}>Run now</ConfirmButton></Line>
      )}
    </Body>
  );
}

const SIREN = { ON: 1, OFF: 2, TONES: 4, VOLUME: 8 };

/** Loud, so turning it on takes a slide. Turning it off is one tap. */
export function SirenDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const on = e.state === 'on';
  const [tone, setTone] = useState<string>();
  const [volume, setVolume] = useState(50);
  const raw = e.attributes.available_tones;
  const tones = Array.isArray(raw) ? raw.map((t) => ({ value: String(t), label: prettyState(String(t)) }))
    : raw && typeof raw === 'object' ? Object.entries(raw).map(([value, label]) => ({ value, label: prettyState(String(label)) })) : [];
  const start = () => void act('siren.turn_on', {
    ...(can(e, SIREN.TONES) && tone ? { tone } : {}),
    ...(can(e, SIREN.VOLUME) ? { volume_level: volume / 100 } : {}),
  });
  return (
    <Body e={e} problem={problem} more={{ omit: ['available_tones'] }}>
      <Headline e={e} />
      {!isGone(e) && (
        <>
          {!on && can(e, SIREN.VOLUME) && <Slider name="Volume" label="Volume" value={volume} text={(v) => `${v}%`} onSet={setVolume} />}
          {!on && can(e, SIREN.TONES) && tones.length > 0 && (
            <Line name="Sound"><Choice label="Sound" value={tone} placeholder="Its usual one" options={tones} onPick={async (v) => { setTone(v); return true; }} /></Line>
          )}
          {on
            ? can(e, SIREN.OFF) && <div className="sd-buttons"><button type="button" className="sh-pill is-strong is-big" onClick={() => void act('siren.turn_off')}>Turn off</button></div>
            : can(e, SIREN.ON) && <Slide name={`Sound ${friendly(e)}`} words="Slide to sound it" again="Tap again to sound it" icon={<Siren size={20} />} onAct={start} />}
        </>
      )}
    </Body>
  );
}
