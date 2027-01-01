import { useState } from 'react';
import { useEntity, useHassSource } from '../../hass/context';
import { kinFor } from '../../home/kin';
import type { HassEntity } from '../../types';
import { formatNumber, prettyState } from '../../util';
import { Segment, Stepper } from '../../components/Controls';
import { useAct } from '../../components/useAct';
import { Body, Headline, Line, Pick, Slider, Switch, optionsOf } from './parts';
import { can, isGone, stateWords } from './words';
import { speedWords, speedsOf, toStep } from '../../components/fanSpeeds';

const FEAT = { SPEED: 1, OSCILLATE: 2, DIRECTION: 4, PRESET: 8, OFF: 16, ON: 32 };
const OMIT = ['percentage', 'percentage_step', 'oscillating', 'direction', 'preset_modes', 'preset_mode', 'angle_low', 'angle_high'];

/** Two presets, "Auto" and its opposite, are one switch. */
const autoOf = (list: unknown): [auto: string, not: string] | null => {
  const l = Array.isArray(list) ? list.map(String) : [];
  const auto = l.find((x) => /^auto$/i.test(x));
  const not = l.find((x) => /^(normal|manual)$/i.test(x));
  return l.length === 2 && auto && not ? [auto, not] : null;
};

export function FanDetail({ e, ids }: { e: HassEntity; ids?: string[] }) {
  const { act, problem } = useAct(ids ?? e.entity_id);
  const [live, setLive] = useState<number | null>(null);
  const kin = kinFor(useHassSource());
  const heater = useEntity((!ids && kin.heaterOf.get(e.entity_id)) || '');
  const night = useEntity((!ids && kin.nightOf.get(e.entity_id)) || '');
  const heat = useAct(heater?.entity_id ?? e.entity_id);
  const quiet = useAct(night?.entity_id ?? e.entity_id);
  const a = e.attributes;
  const on = e.state === 'on';
  const level = on ? Math.round(Number(a.percentage ?? 0)) : 0;
  const speeds = can(e, FEAT.SPEED) ? speedsOf(e) : null;
  const at = speeds?.reduce((best, s) => (Math.abs(Number(s.value) - level) < Math.abs(Number(best.value) - level) ? s : best));
  // Before 2024.8 Home Assistant did not say whether a fan can be switched; all of them could.
  const power = can(e, on ? FEAT.OFF : FEAT.ON) || (!can(e, FEAT.ON) && !can(e, FEAT.OFF));
  const shown = live ?? level;
  const words = isGone(e) || e.state === 'unknown' || !can(e, FEAT.SPEED) || (on && !level && live === null) ? stateWords(e)
    : speeds ? (on ? at!.label : 'Off') : speedWords(e, shown);
  const heats = on && heater?.state === 'heat';
  const auto = can(e, FEAT.PRESET) ? autoOf(a.preset_modes) : null;
  // It says "cool", but it only blows: the word here is what it does.
  const blow = ((heater?.attributes.hvac_modes as string[] | undefined) ?? []).find((m) => m === 'fan_only' || m === 'cool');
  const now = heater?.attributes.current_temperature;
  const target = Number(heater?.attributes.temperature ?? NaN);
  const heating = heats && (heater.attributes.hvac_action === 'idle' ? `Warm enough at ${formatNumber(target)}°` : `Heating to ${formatNumber(target)}°`);
  const setSpeed = (v: number) => (v > 0 ? act('fan.set_percentage', { percentage: v }) : act('fan.turn_off'));

  return (
    <Body e={e} problem={problem ?? heat.problem ?? quiet.problem} more={{ omit: OMIT, noHistory: !!ids, noChanges: !!ids }}>
      <Headline e={e} words={heating || words} sub={heater && now != null ? `${heating ? `${words}, ` : ''}${formatNumber(Number(now))}° in the room` : undefined} control={power && <Switch on={on} label="Fan" onSet={(v) => act(v ? 'fan.turn_on' : 'fan.turn_off')} />} />
      {!isGone(e) && (
        <>
          {heater && !isGone(heater) && blow && (
            <>
              <Segment label="What it does" value={!on ? undefined : heats ? 'heat' : 'blow'} options={[{ value: 'blow', label: 'Fan' }, { value: 'heat', label: 'Heat' }]}
                onPick={(v) => heat.act('climate.set_hvac_mode', { hvac_mode: v === 'heat' ? 'heat' : blow })} />
              {/* Only while it heats: on some of them, changing this number starts the heater. */}
              {heats && Number.isFinite(target) && (
                <Line name="Heat the room to">
                  <Stepper label="Heat the room to" value={target} min={Number(heater.attributes.min_temp ?? 5)} max={Number(heater.attributes.max_temp ?? 35)} step={Number(heater.attributes.target_temp_step) || 1}
                    onSet={(v) => heat.act('climate.set_temperature', { temperature: v })} />
                </Line>
              )}
            </>
          )}
          {speeds
            ? <Segment label="Speed" value={at?.value} options={speeds} onPick={(v) => setSpeed(Number(v))} />
            : can(e, FEAT.SPEED) && <Slider label="Speed" value={level} step={Number(a.percentage_step) || 1} text={(v) => speedWords(e, v)} atEnd onLive={(v) => setLive(v === null ? null : toStep(e, v))} onSet={(v) => setSpeed(toStep(e, v))} />}
          <div className="sd-lines">
            {auto && (
              <Line name="Choose the speed by itself">
                <Switch on={a.preset_mode === auto[0]} label="Choose the speed by itself" onSet={(v) => act('fan.set_preset_mode', { preset_mode: auto[v ? 0 : 1] })} />
              </Line>
            )}
            {night && !isGone(night) && (
              <Line name="Night mode"><Switch on={night.state === 'on'} label="Night mode" onSet={(v) => quiet.act(v ? 'switch.turn_on' : 'switch.turn_off')} /></Line>
            )}
            {can(e, FEAT.PRESET) && !auto && <Pick name="Preset" value={(a.preset_mode as string) ?? undefined} options={optionsOf(a.preset_modes, prettyState)} onPick={(v) => act('fan.set_preset_mode', { preset_mode: v })} />}
            {can(e, FEAT.OSCILLATE) && (
              <Line name="Turn side to side"><Switch on={a.oscillating === true} label="Turn side to side" onSet={(v) => act('fan.oscillate', { oscillating: v })} /></Line>
            )}
            {can(e, FEAT.DIRECTION) && (
              <Pick name={heater ? 'Air comes out of' : 'Direction'} value={a.direction as string}
                options={heater ? [{ value: 'forward', label: 'The front' }, { value: 'reverse', label: 'The back' }] : [{ value: 'forward', label: 'Forward' }, { value: 'reverse', label: 'Reverse' }]} onPick={(v) => act('fan.set_direction', { direction: v })} />
            )}
          </div>
        </>
      )}
    </Body>
  );
}
