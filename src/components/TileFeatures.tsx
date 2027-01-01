import { ChevronDown, ChevronUp, Droplets, Fan, Flame, Lock, LockOpen, Power, Snowflake, Square, SunSnow, Wand } from 'lucide-react';
import type { HassEntity } from '../types';
import type { TileFeature } from '../widgets/tileContract';
import { prettyState } from '../util';
import { MODE, can, isGone } from '../dashboard/detail/words';
import { useGuarded } from '../dashboard/rows/useGuarded';
import { Rail } from '../home/Rail';
import { useDashboard } from '../dashboard/store';
import '../home/home.css';
import { Choice, ConfirmButton, Segment, Stepper, type Option } from './Controls';
import { speedsOf } from './fanSpeeds';
import { useAct, type Act } from './useAct';
import { useHassSource } from '../hass/context';
import { kinFor } from '../home/kin';

/**
 * The strip of small controls under a card's name, also used in the right-click menu. Every
 * control asks the device what it can do, and anything that opens the house asks twice.
 */
export function TileFeatures({ entity, features }: { entity: HassEntity; features: TileFeature[] }) {
  const { act, problem } = useAct(entity.entity_id);
  if (!features.length || isGone(entity)) return null;
  return (
    // A card opens its sheet when pressed; its controls must not.
    <div className="simui-feats" onClick={(ev) => ev.stopPropagation()}>
      {features.map((f, i) => <Feature key={`${f.type}-${i}`} e={entity} feature={f} act={act} />)}
      {problem && <p className="simui-feat-problem" role="alert">{problem}</p>}
    </div>
  );
}

function Feature({ e, feature, act }: { e: HassEntity; feature: TileFeature; act: Act }) {
  switch (feature.type) {
    case 'cover-open-close': return <CoverButtons e={e} act={act} />;
    case 'climate-hvac-modes': return <Modes e={e} modes={feature.modes} style={feature.style} act={act} />;
    case 'climate-fan-modes': return <FanModes e={e} act={act} />;
    case 'target-temperature': return <Target e={e} act={act} />;
    case 'fan-speed': return <FanSpeed e={e} act={act} />;
    case 'fan-oscillate': return <Oscillate e={e} act={act} />;
    case 'lock-commands': return <LockButton e={e} act={act} />;
    case 'alarm-modes': return <AlarmModes e={e} modes={feature.modes} act={act} />;
  }
}

interface P { e: HassEntity; act: Act }

function CoverButtons({ e, act }: P) {
  const care = useGuarded(e.entity_id);
  const free = e.attributes.assumed_state === true || e.state === 'unknown';
  const name = String(e.attributes.friendly_name ?? 'it');
  const up = <ChevronUp size={18} />;
  const shut = !free && e.state === 'open' && Number(e.attributes.current_position ?? 100) >= 100;
  return (
    <div className="simui-controls">
      {can(e, 1) && (care
        ? <ConfirmButton className="simui-sbtn is-wide" name={`Open ${name}`} disabled={shut} onConfirm={() => void act('cover.open_cover')}>Open</ConfirmButton>
        : <button type="button" className="simui-sbtn" aria-label={`Open ${name}`} disabled={shut} onClick={() => void act('cover.open_cover')}>{up}</button>)}
      {can(e, 8) && <button type="button" className="simui-sbtn" aria-label={`Stop ${name}`} onClick={() => void act('cover.stop_cover')}><Square size={12} fill="currentColor" /></button>}
      {can(e, 2) && (care
        ? <ConfirmButton className="simui-sbtn is-wide" name={`Close ${name}`} disabled={!free && e.state === 'closed'} onConfirm={() => void act('cover.close_cover')}>Close</ConfirmButton>
        : <button type="button" className="simui-sbtn" aria-label={`Close ${name}`} disabled={!free && e.state === 'closed'} onClick={() => void act('cover.close_cover')}><ChevronDown size={18} /></button>)}
    </div>
  );
}

const MODE_ICON: Record<string, typeof Flame> = { heat: Flame, cool: Snowflake, heat_cool: SunSnow, auto: Wand, dry: Droplets, fan_only: Fan, off: Power };

function Modes({ e, modes, style, act }: P & { modes: string[]; style?: 'icons' | 'dropdown' }) {
  // The card may have been set up for another thermostat: offer only what this one has.
  const has = (e.attributes.hvac_modes as string[] | undefined) ?? [];
  const blows = kinFor(useHassSource()).fanOf.has(e.entity_id); // its "cool" is only the fan
  const options: Option[] = modes.filter((m) => has.includes(m)).map((m) => {
    const fan = blows && m === 'cool';
    const Icon = fan ? Fan : MODE_ICON[m] ?? Power;
    return { value: m, label: fan ? 'Fan' : MODE[m] ?? prettyState(m), icon: <Icon size={17} /> };
  });
  if (!options.length) return null;
  const pick = (m: string) => act('climate.set_hvac_mode', { hvac_mode: m });
  return style === 'dropdown'
    ? <Choice label="Mode" value={e.state} options={options} onPick={pick} />
    : <Segment label="Mode" value={e.state} options={options} icons={style === 'icons'} onPick={pick} />;
}

function FanModes({ e, act }: P) {
  const modes = (e.attributes.fan_modes as string[] | undefined) ?? [];
  if (!modes.length || !can(e, 8)) return null;
  return <Choice label="Fan" value={e.attributes.fan_mode as string} options={modes.map((m) => ({ value: m, label: prettyState(m) }))} onPick={(m) => act('climate.set_fan_mode', { fan_mode: m })} />;
}

function Target({ e, act }: P) {
  const a = e.attributes;
  const max = Number(a.max_temp ?? 35);
  // Changing it while a fan heater only blows would start the heater.
  const heater = kinFor(useHassSource()).fanOf.has(e.entity_id);
  if (a.temperature == null || !can(e, 1) || (heater && e.state !== 'heat')) return null;
  return (
    <Stepper label="Temperature" value={Number(a.temperature)} min={Number(a.min_temp ?? 7)} max={max} step={Number(a.target_temp_step) || (max > 50 ? 1 : 0.5)}
      onSet={(v) => act('climate.set_temperature', { temperature: v })} />
  );
}

function FanSpeed({ e, act }: P) {
  if (!can(e, 1)) return null;
  const level = e.state === 'on' ? Math.round(Number(e.attributes.percentage ?? 0)) : 0;
  const set = (v: number) => (v > 0 ? act('fan.set_percentage', { percentage: v }) : act('fan.turn_off'));
  const speeds = speedsOf(e);
  if (speeds) {
    const at = speeds.reduce((best, s) => (Math.abs(Number(s.value) - level) < Math.abs(Number(best.value) - level) ? s : best));
    return <Segment label="Speed" value={at.value} options={speeds} onPick={(v) => set(Number(v))} />;
  }
  return <div className="simui-feat-rail"><Rail value={level} label="Speed" text={(v) => (v > 0 ? `${v}%` : 'Off')} onSet={set} /></div>;
}

function Oscillate({ e, act }: P) {
  if (!can(e, 2)) return null;
  const on = e.attributes.oscillating === true;
  return (
    <button type="button" className={`simui-ftoggle${on ? ' is-active' : ''}`} aria-pressed={on} onClick={() => void act('fan.oscillate', { oscillating: !on })}>Side to side</button>
  );
}

function LockButton({ e, act }: P) {
  const { openSheet } = useDashboard();
  const locked = e.state === 'locked';
  const busy = ['locking', 'unlocking', 'opening'].includes(e.state);
  const name = String(e.attributes.friendly_name ?? 'the door');
  if (!locked) {
    return <button type="button" className="simui-ftoggle is-hot" disabled={busy} onClick={() => void act('lock.lock')}><Lock size={15} />Lock</button>;
  }
  // The code pad is in the sheet.
  if (e.attributes.code_format) return <button type="button" className="simui-ftoggle" onClick={() => openSheet(e.entity_id)}><LockOpen size={15} />Unlock with code</button>;
  return <ConfirmButton className="simui-ftoggle" name={`Unlock ${name}`} disabled={busy} onConfirm={() => void act('lock.unlock')}><LockOpen size={15} />Unlock</ConfirmButton>;
}

const ALARM: Record<string, [bit: number, service: string, label: string]> = {
  disarmed: [0, 'alarm_disarm', 'Turn off'], armed_home: [1, 'alarm_arm_home', 'Home'], armed_away: [2, 'alarm_arm_away', 'Away'], armed_night: [4, 'alarm_arm_night', 'Night'],
  armed_vacation: [32, 'alarm_arm_vacation', 'Holiday'], armed_custom_bypass: [16, 'alarm_arm_custom_bypass', 'Custom'],
};

function AlarmModes({ e, modes, act }: P & { modes: string[] }) {
  const { openSheet } = useDashboard();
  const off = e.state === 'disarmed';
  const code = !!e.attributes.code_format && (off ? e.attributes.code_arm_required : e.attributes.code_disarm_required) !== false;
  if (code) return <button type="button" className="simui-ftoggle" onClick={() => openSheet(e.entity_id)}>{off ? 'Turn on with code' : 'Turn off with code'}</button>;
  const ways = off ? modes.filter((m) => m !== 'disarmed' && ALARM[m] && can(e, ALARM[m][0])) : ['disarmed'];
  return (
    <div className="simui-controls">
      {ways.map((m) => (
        <ConfirmButton key={m} className="simui-ftoggle" name={off ? `Turn on the alarm, ${ALARM[m][2]}` : 'Turn off the alarm'} onConfirm={() => void act(`alarm_control_panel.${ALARM[m][1]}`)}>
          {ALARM[m][2]}
        </ConfirmButton>
      ))}
    </div>
  );
}
