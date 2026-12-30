import { useState } from 'react';
import type { HassEntity } from '../../types';
import { prettyState } from '../../util';
import { Segment } from '../../components/Controls';
import { useAct } from '../../components/useAct';
import { Body, Headline, Line, Pick, Slider, Switch, optionsOf } from './parts';
import { can, isGone, stateWords } from './words';
import { speedsOf } from '../../components/fanSpeeds';

const FEAT = { SPEED: 1, OSCILLATE: 2, DIRECTION: 4, PRESET: 8, OFF: 16, ON: 32 };
const OMIT = ['percentage', 'percentage_step', 'oscillating', 'direction', 'preset_modes', 'preset_mode'];

export function FanDetail({ e, ids }: { e: HassEntity; ids?: string[] }) {
  const { act, problem } = useAct(ids ?? e.entity_id);
  const [live, setLive] = useState<number | null>(null);
  const a = e.attributes;
  const on = e.state === 'on';
  const level = on ? Math.round(Number(a.percentage ?? 0)) : 0;
  const speeds = can(e, FEAT.SPEED) ? speedsOf(e) : null;
  const at = speeds?.reduce((best, s) => (Math.abs(Number(s.value) - level) < Math.abs(Number(best.value) - level) ? s : best));
  // Before 2024.8 Home Assistant did not say whether a fan can be switched; all of them could.
  const power = can(e, on ? FEAT.OFF : FEAT.ON) || (!can(e, FEAT.ON) && !can(e, FEAT.OFF));
  const shown = live ?? level;
  const words = isGone(e) || e.state === 'unknown' || !can(e, FEAT.SPEED) || (on && !level && live === null) ? stateWords(e)
    : speeds ? (on ? at!.label : 'Off') : shown > 0 ? `${shown}%` : 'Off';
  const setSpeed = (v: number) => (v > 0 ? act('fan.set_percentage', { percentage: v }) : act('fan.turn_off'));

  return (
    <Body e={e} problem={problem} more={{ omit: OMIT, noHistory: !!ids, noChanges: !!ids }}>
      <Headline e={e} words={words} control={power && <Switch on={on} label="Fan" onSet={(v) => act(v ? 'fan.turn_on' : 'fan.turn_off')} />} />
      {!isGone(e) && (
        <>
          {speeds
            ? <Segment label="Speed" value={at?.value} options={speeds} onPick={(v) => setSpeed(Number(v))} />
            : can(e, FEAT.SPEED) && <Slider label="Speed" value={level} text={(v) => (v > 0 ? `${v}%` : 'Off')} onLive={setLive} onSet={setSpeed} />}
          <div className="sd-lines">
            {can(e, FEAT.PRESET) && <Pick name="Preset" value={(a.preset_mode as string) ?? undefined} options={optionsOf(a.preset_modes, prettyState)} onPick={(v) => act('fan.set_preset_mode', { preset_mode: v })} />}
            {can(e, FEAT.OSCILLATE) && (
              <Line name="Turn side to side"><Switch on={a.oscillating === true} label="Turn side to side" onSet={(v) => act('fan.oscillate', { oscillating: v })} /></Line>
            )}
            {can(e, FEAT.DIRECTION) && (
              <Pick name="Direction" value={a.direction as string} options={[{ value: 'forward', label: 'Forward' }, { value: 'reverse', label: 'Reverse' }]} onPick={(v) => act('fan.set_direction', { direction: v })} />
            )}
          </div>
        </>
      )}
    </Body>
  );
}
