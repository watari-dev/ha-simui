import type { CSSProperties } from 'react';
import { Droplets, Heater, Thermometer } from 'lucide-react';
import { DOING, MODE } from '../dashboard/detail/words';
import { domainOf, formatNumber, prettyState, supportsFeature } from '../util';
import { aims, power } from './ac';
import { ICON, type P } from './rowTypes';
import { Disc, Row, Toggle } from './Row';
import { rangeOf, TargetStepper } from './TargetStepper';
import { useLineCall } from './useLine';

const LAMP: Record<string, string> = { heating: 'var(--heat)', preheating: 'var(--heat)', cooling: 'var(--chill)' };

/** A thermostat by itself. Its temperature is there to change while it aims for one; off, it has a switch. */
export function ClimateRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const a = e.attributes;
  const off = e.state === 'off';
  const has = !!rangeOf(e) || (a.temperature != null && (supportsFeature(e, 1) || a.supported_features == null));
  const p = power(e);
  const flip = p ? () => { const [service, , data] = off ? p.on : p.off; void call('climate', service.split('.')[1], data); } : undefined;
  const now = Number(a.current_temperature ?? NaN);
  const action = String(a.hvac_action ?? '');
  const doing = off ? 'Off' : e.state === 'unknown' ? 'No report yet' : DOING[action] ?? MODE[e.state] ?? prettyState(e.state);
  // Lit while it works, not while it waits.
  const busy = !off && e.state !== 'unknown' && (action ? !['idle', 'off'].includes(action) : true);
  return (
    <Row
      line={line}
      className={busy ? 'is-lit is-plain' : ''}
      style={busy && LAMP[action] ? { '--lamp': LAMP[action] } as CSSProperties : undefined}
      lead={<Disc on={busy} pressed={!off} label={`${line.name} on or off`} onToggle={flip}><Thermometer {...ICON} /></Disc>}
      state={Number.isFinite(now) ? `${doing}, ${formatNumber(now)}° now` : doing}
      control={has && (aims(e) || !flip) ? <TargetStepper e={e} name={line.name} /> : flip ? <Toggle on={!off} label={line.name} onToggle={flip} /> : null}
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
