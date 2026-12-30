import { useRef } from 'react';
import type { HassEntity } from '../../types';
import { clamp, prettyState } from '../../util';
import { Stepper } from '../../components/Controls';
import { TempDial } from '../../components/TempDial';
import { useAct } from '../../components/useAct';
import { Body, Headline, Line, Pick, Slider, Switch, optionsOf } from './parts';
import { DOING, MODE, can, isGone, reading } from './words';

const FEAT = { TARGET: 1, RANGE: 2, HUMIDITY: 4, FAN: 8, PRESET: 16, SWING: 32, OFF: 128, ON: 256, SWING_ACROSS: 512 };
const OMIT = [
  'temperature', 'target_temp_low', 'target_temp_high', 'target_temp_step', 'min_temp', 'max_temp', 'hvac_modes', 'hvac_action', 'current_temperature', 'current_humidity',
  'humidity', 'min_humidity', 'max_humidity', 'preset_modes', 'preset_mode', 'fan_modes', 'fan_mode', 'swing_modes', 'swing_mode', 'swing_horizontal_modes', 'swing_horizontal_mode',
];
const num = (v: unknown): number | null => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

export function ClimateDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const a = e.attributes;
  const off = e.state === 'off';
  const modes = Array.isArray(a.hvac_modes) ? (a.hvac_modes as string[]) : [];
  const min = num(a.min_temp) ?? 7;
  const max = num(a.max_temp) ?? 35;
  const step = num(a.target_temp_step) || (max > 50 ? 1 : 0.5); // Fahrenheit homes move by whole degrees
  const target = can(e, FEAT.TARGET) ? num(a.temperature) : null;
  const low = can(e, FEAT.RANGE) ? num(a.target_temp_low) : null;
  const high = can(e, FEAT.RANGE) ? num(a.target_temp_high) : null;
  const range = target === null && low !== null && high !== null;
  const now = num(a.current_temperature);
  const damp = num(a.current_humidity);
  const action = String(a.hvac_action ?? '');
  const doing = off ? 'Off' : DOING[action] ?? MODE[e.state] ?? prettyState(e.state);
  const tint = off ? 'off' : /heat/.test(action || e.state) && !/_/.test(action || e.state) ? 'heat' : /cool/.test(action || e.state) && !/_/.test(action || e.state) ? 'cool' : 'plain';
  const sub = [now !== null && `${reading(now)}° now`, damp !== null && `${reading(damp)}% humidity`].filter(Boolean).join(', ');
  // The switch stands in only where the modes have no "off" of their own.
  const power = !modes.includes('off') && can(e, FEAT.ON) && can(e, FEAT.OFF);
  // Both go out together. A change to one must carry the other as just asked for, not as it still reads.
  const asked = useRef<{ at: number; low?: number; high?: number }>({ at: 0 });
  const pair = async (part: { low?: number; high?: number }) => {
    const mine = (asked.current = { ...(Date.now() - asked.current.at < 6000 ? asked.current : {}), ...part, at: Date.now() });
    const ok = await act('climate.set_temperature', { target_temp_low: mine.low ?? low, target_temp_high: mine.high ?? high });
    if (!ok && asked.current === mine) asked.current = { at: 0 };
    return ok;
  };

  return (
    <Body e={e} problem={problem} more={{ omit: OMIT, attr: now !== null ? 'current_temperature' : undefined, unit: '°', title: 'Temperature, last 24 hours' }}>
      <Headline
        e={e}
        words={isGone(e) ? undefined : e.state === 'unknown' ? undefined : doing}
        sub={sub || undefined}
        control={power && <Switch on={!off} label="On or off" onSet={(v) => act(v ? 'climate.turn_on' : 'climate.turn_off')} />}
      />
      {!isGone(e) && (
        <>
          {target !== null && (
            <TempDial value={target} min={min} max={max} step={step} now={now} tint={tint} onSet={(v) => act('climate.set_temperature', { temperature: v })} />
          )}
          {range && (
            <div className="sd-lines">
              <Line name="Heat to">
                <Stepper label="Heat to" value={low} min={min} max={clamp(high - step, min, max)} step={step} onSet={(v) => pair({ low: v })} />
              </Line>
              <Line name="Cool to">
                <Stepper label="Cool to" value={high} min={clamp(low + step, min, max)} max={max} step={step} onSet={(v) => pair({ high: v })} />
              </Line>
            </div>
          )}
          {modes.length > 1 && (
            <Pick wide name="Mode" value={e.state} options={optionsOf(modes, (m) => MODE[m] ?? prettyState(m))} onPick={(m) => act('climate.set_hvac_mode', { hvac_mode: m })} />
          )}
          {can(e, FEAT.HUMIDITY) && num(a.humidity) !== null && (
            <Slider name="Humidity to reach" label="Humidity to reach" value={Number(a.humidity)} min={num(a.min_humidity) ?? 30} max={num(a.max_humidity) ?? 99}
              text={(v) => `${v}%`} atEnd onSet={(v) => act('climate.set_humidity', { humidity: v })} />
          )}
          <div className="sd-lines">
            {can(e, FEAT.FAN) && <Pick name="Fan" value={a.fan_mode as string} options={optionsOf(a.fan_modes, prettyState)} onPick={(v) => act('climate.set_fan_mode', { fan_mode: v })} />}
            {can(e, FEAT.PRESET) && <Pick name="Preset" value={a.preset_mode as string} options={optionsOf(a.preset_modes, prettyState)} onPick={(v) => act('climate.set_preset_mode', { preset_mode: v })} />}
            {can(e, FEAT.SWING) && <Pick name="Swing" value={a.swing_mode as string} options={optionsOf(a.swing_modes, prettyState)} onPick={(v) => act('climate.set_swing_mode', { swing_mode: v })} />}
            {can(e, FEAT.SWING_ACROSS) && (
              <Pick name="Side to side" value={a.swing_horizontal_mode as string} options={optionsOf(a.swing_horizontal_modes, prettyState)}
                onPick={(v) => act('climate.set_swing_horizontal_mode', { swing_horizontal_mode: v })} />
            )}
          </div>
        </>
      )}
    </Body>
  );
}
