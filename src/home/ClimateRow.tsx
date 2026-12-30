import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Droplets, Heater, Thermometer } from 'lucide-react';
import { clamp, domainOf, formatNumber, prettyState, supportsFeature } from '../util';
import { ICON, type P } from './rowTypes';
import { Disc, Row, Toggle } from './Row';
import { useLineCall } from './useLine';

const DOING: Record<string, string> = {
  heating: 'Heating', cooling: 'Cooling', drying: 'Drying', fan: 'Fan only', idle: 'Idle', preheating: 'Heating', defrosting: 'Defrosting',
};
const MODE: Record<string, string> = {
  off: 'Off', heat: 'Heat', cool: 'Cool', heat_cool: 'On', auto: 'Auto', dry: 'Dry', fan_only: 'Fan only', unknown: 'No report yet',
};
const LAMP: Record<string, string> = { heating: 'var(--heat)', preheating: 'var(--heat)', cooling: 'var(--chill)' };
const FEAT = { TARGET: 1, OFF: 128, ON: 256 };

/** How this thermostat is turned on and off, if it can be. Older ones only change mode. */
function power(e: P['e']): { on: [string, object?]; off: [string, object?] } | null {
  const modes = (e.attributes.hvac_modes as string[] | undefined) ?? [];
  const first = ['heat_cool', 'auto', 'heat', 'cool'].find((m) => modes.includes(m)) ?? modes.find((m) => m !== 'off');
  if (supportsFeature(e, FEAT.ON) && supportsFeature(e, FEAT.OFF)) return { on: ['turn_on'], off: ['turn_off'] };
  return modes.includes('off') && first
    ? { on: ['set_hvac_mode', { hvac_mode: first }], off: ['set_hvac_mode', { hvac_mode: 'off' }] }
    : null;
}

export function ClimateRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const a = e.attributes;
  const off = e.state === 'off';
  const low = Number(a.target_temp_low ?? NaN);
  const high = Number(a.target_temp_high ?? NaN);
  const range = a.temperature == null && Number.isFinite(low) && Number.isFinite(high);
  const has = range || (a.temperature != null && (supportsFeature(e, FEAT.TARGET) || a.supported_features == null));
  const step = Number(a.target_temp_step) || 1;
  const base = range ? low : Number(a.temperature);
  const min = Number(a.min_temp ?? 7);
  const max = Number(a.max_temp ?? 35) - (range ? high - low : 0); // both ends move together
  const [want, setWant] = useState<number | null>(null);
  const timer = useRef<number>(undefined);
  const waiting = useRef<(() => Promise<boolean>) | null>(null);
  useEffect(() => { setWant(null); }, [base]);

  const send = () => {
    const go = waiting.current;
    waiting.current = null;
    window.clearTimeout(timer.current);
    if (!go) return;
    // The number on screen is a wish until Home Assistant says so. Give up on it after a while.
    void go().then((ok) => {
      if (!ok) setWant(null);
      else if (!waiting.current) timer.current = window.setTimeout(() => setWant(null), 8000);
    });
  };
  const leaving = useRef(send);
  leaving.current = send;
  useEffect(() => () => leaving.current(), []); // leaving the page must not lose the last tap

  // Three quick taps are one command: the last number wins.
  const nudge = (d: number) => {
    const next = clamp(Math.round(((want ?? base) + d) * 100) / 100, min, Math.max(min, max));
    setWant(next);
    waiting.current = () => call('climate', 'set_temperature', range
      ? { target_temp_low: next, target_temp_high: high + (next - low) }
      : { temperature: next });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(send, 600);
  };
  const p = power(e);
  const flip = p ? () => { const [s, d] = off ? p.on : p.off; void call('climate', s, d as Record<string, unknown>); } : undefined;
  const v = want ?? base;
  const now = Number(a.current_temperature ?? NaN);
  const action = String(a.hvac_action ?? '');
  const doing = off ? 'Off' : DOING[action] ?? MODE[e.state] ?? prettyState(e.state);
  // Lit while it works, not while it waits.
  const busy = !off && e.state !== 'unknown' && (action ? !['idle', 'off'].includes(action) : true);
  const target = range ? `${formatNumber(v)}–${formatNumber(high + (v - low))}°` : `${formatNumber(v)}°`;

  return (
    <Row
      line={line}
      className={busy ? 'is-lit is-plain' : ''}
      style={busy && LAMP[action] ? { '--lamp': LAMP[action] } as CSSProperties : undefined}
      lead={<Disc on={busy} pressed={!off} label={`${line.name} on or off`} onToggle={flip}><Thermometer {...ICON} /></Disc>}
      state={Number.isFinite(now) ? `${doing}, ${formatNumber(now)}° now` : doing}
      control={has ? (
        <div className={`sh-step${off ? ' is-off' : ''}`}>
          <button type="button" aria-label={`${line.name} cooler`} disabled={v <= min} onClick={() => nudge(-step)}>−</button>
          <b className={range ? 'is-range' : ''} aria-live="polite">{target}</b>
          <button type="button" aria-label={`${line.name} warmer`} disabled={v >= max} onClick={() => nudge(step)}>+</button>
        </div>
      ) : flip ? <Toggle on={!off} label={line.name} onToggle={flip} /> : null}
    />
  );
}

/** Humidifiers and hot water: on or off here, the numbers in the sheet. */
export function AirRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const water = domainOf(e.entity_id) === 'water_heater';
  const on = !['off', 'unknown'].includes(e.state);
  const can = !water || supportsFeature(e, 8);
  const flip = can ? () => call(water ? 'water_heater' : 'humidifier', on ? 'turn_off' : 'turn_on') : undefined;
  const now = Number((water ? e.attributes.current_temperature : e.attributes.current_humidity) ?? NaN);
  const word = water ? prettyState(e.state) : on ? 'On' : e.state === 'unknown' ? 'No report yet' : 'Off';
  const Icon = water ? Heater : Droplets;
  return (
    <Row
      line={line}
      className={on ? 'is-lit is-plain' : ''}
      lead={<Disc on={on} label={`${line.name} on or off`} onToggle={flip}><Icon {...ICON} /></Disc>}
      state={Number.isFinite(now) ? `${word}, ${formatNumber(now)}${water ? '°' : '%'} now` : word}
      control={flip ? <Toggle on={on} label={line.name} onToggle={flip} /> : null}
    />
  );
}
