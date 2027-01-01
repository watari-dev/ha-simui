import { useState, type CSSProperties } from 'react';
import { useEntity, useHassSource } from '../hass/context';
import { formatNumber, supportsFeature } from '../util';
import { speedWords, toStep } from '../components/fanSpeeds';
import { kinFor } from './kin';
import { FanPicture } from './pictures';
import { Rail } from './Rail';
import { Disc, Row, Toggle } from './Row';
import { ICON, type P } from './rowTypes';
import { TargetStepper } from './TargetStepper';
import { useLineCall } from './useLine';
import { Flame } from 'lucide-react';

/** A fan. One that also heats is still one line: its temperature shows only while it heats. */
export function FanRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const source = useHassSource();
  const heater = useEntity(line.heater ?? (line.ids.length === 1 ? kinFor(source).heaterOf.get(e.entity_id) : undefined) ?? '');
  const [live, setLive] = useState<number | null>(null);
  const on = e.state === 'on';
  const speeds = supportsFeature(e, 1);
  const level = on ? Number(e.attributes.percentage ?? 100) : 0;
  const shown = live ?? level;
  const flip = () => call('fan', on ? 'turn_off' : 'turn_on');
  const heats = on && heater?.state === 'heat';
  const auto = on && live === null && /^auto$/i.test(String(e.attributes.preset_mode ?? ''));
  const target = Number(heater?.attributes.temperature ?? NaN);
  const speed = speeds ? speedWords(e, shown) : 'On';
  const words = e.state === 'unknown' && live === null ? 'No report yet'
    : shown <= 0 ? 'Off'
      : heats && live === null ? (heater.attributes.hvac_action === 'idle' ? `Warm enough at ${formatNumber(target)}°` : `Heating to ${formatNumber(target)}°`)
        : auto ? 'Auto' : speed;
  return (
    <Row
      line={line}
      className={`is-plain ${shown > 0 ? 'is-lit' : ''}`}
      style={heats ? { '--lamp': 'var(--heat)' } as CSSProperties : undefined}
      lead={(
        <Disc on={shown > 0} label={`${line.name} on or off`} onToggle={flip}>
          {heats ? <Flame {...ICON} /> : <FanPicture on={shown > 0} speed={speeds ? shown : undefined} />}
        </Disc>
      )}
      state={words}
      control={heats && Number.isFinite(target) ? <TargetStepper e={heater} name={line.name} />
        : speeds ? (
          // Sent when the finger lifts: a machine with ten speeds should not run through all of them, or stop on the way.
          <Rail value={level} label={`${line.name} speed`} text={(v) => speedWords(e, v)} onLive={(v) => setLive(v === null ? null : toStep(e, v))} atEnd
            step={Number(e.attributes.percentage_step) || 5}
            onSet={(v) => (toStep(e, v) > 0 ? call('fan', 'set_percentage', { percentage: toStep(e, v) }) : call('fan', 'turn_off'))} />
        ) : <Toggle on={on} label={line.name} onToggle={flip} />}
    />
  );
}
