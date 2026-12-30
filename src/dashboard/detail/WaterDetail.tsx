import type { HassEntity } from '../../types';
import { prettyState } from '../../util';
import { TempDial } from '../../components/TempDial';
import { useAct } from '../../components/useAct';
import { Body, Headline, Line, Pick, Slider, Switch, optionsOf } from './parts';
import { can, isGone, reading, stateWords } from './words';

const num = (v: unknown): number | null => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

const ACTION: Record<string, string> = { humidifying: 'Adding moisture', drying: 'Drying the air', idle: 'Resting' };

export function HumidifierDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const a = e.attributes;
  const on = e.state === 'on';
  const target = num(a.humidity);
  const now = num(a.current_humidity);
  return (
    <Body e={e} problem={problem} more={{
      omit: ['humidity', 'current_humidity', 'min_humidity', 'max_humidity', 'available_modes', 'mode', 'action'],
      attr: now !== null ? 'current_humidity' : undefined, unit: '%', title: 'Humidity, last 24 hours',
    }}>
      <Headline
        e={e}
        words={on ? ACTION[String(a.action ?? '')] ?? 'On' : undefined}
        sub={now !== null ? `${reading(now)}% in the room` : undefined}
        control={<Switch on={on} label="On or off" onSet={(v) => act(v ? 'humidifier.turn_on' : 'humidifier.turn_off')} />}
      />
      {!isGone(e) && (
        <>
          {target !== null && (
            <Slider name="Keep it at" label="Keep the humidity at" value={target} min={num(a.min_humidity) ?? 0} max={num(a.max_humidity) ?? 100} text={(v) => `${v}%`} atEnd onSet={(v) => act('humidifier.set_humidity', { humidity: v })} />
          )}
          {can(e, 1) && <Pick name="Mode" value={a.mode as string} options={optionsOf(a.available_modes, prettyState)} onPick={(v) => act('humidifier.set_mode', { mode: v })} />}
        </>
      )}
    </Body>
  );
}

const HEATER = { TARGET: 1, MODE: 2, AWAY: 4, POWER: 8 };

export function WaterHeaterDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const a = e.attributes;
  const off = e.state === 'off';
  const target = can(e, HEATER.TARGET) ? num(a.temperature) : null;
  const now = num(a.current_temperature);
  const max = num(a.max_temp) ?? 60;
  const modes = can(e, HEATER.MODE) ? optionsOf(a.operation_list, (m) => stateWords(e, m)) : [];
  const power = can(e, HEATER.POWER) && !modes.some((m) => m.value === 'off');
  return (
    <Body e={e} problem={problem} more={{
      omit: ['temperature', 'current_temperature', 'min_temp', 'max_temp', 'target_temp_high', 'target_temp_low', 'target_temp_step', 'operation_list', 'operation_mode', 'away_mode'],
      attr: now !== null ? 'current_temperature' : undefined, unit: '°', title: 'Water, last 24 hours',
    }}>
      <Headline
        e={e}
        sub={now !== null ? `Water is ${reading(now)}°` : undefined}
        control={power && <Switch on={!off} label="On or off" onSet={(v) => act(v ? 'water_heater.turn_on' : 'water_heater.turn_off')} />}
      />
      {!isGone(e) && (
        <>
          {target !== null && (
            <TempDial value={target} min={num(a.min_temp) ?? 30} max={max} step={num(a.target_temp_step) || 1} now={now} tint={off ? 'off' : 'heat'}
              onSet={(v) => act('water_heater.set_temperature', { temperature: v })} />
          )}
          <Pick wide name="Mode" value={(a.operation_mode as string) ?? e.state} options={modes} onPick={(v) => act('water_heater.set_operation_mode', { operation_mode: v })} />
          {can(e, HEATER.AWAY) && (
            <Line name="Away mode"><Switch on={a.away_mode === 'on' || a.away_mode === true} label="Away mode" onSet={(v) => act('water_heater.set_away_mode', { away_mode: v })} /></Line>
          )}
        </>
      )}
    </Body>
  );
}
