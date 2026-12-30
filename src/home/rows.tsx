import { useMemo, useState, type CSSProperties } from 'react';
import {
  Bot, ChevronDown, ChevronUp, Lamp, LampCeiling, Lightbulb, Plug, Square, WashingMachine, Zap,
} from 'lucide-react';
import { useAggregate, useEntity } from '../hass/context';
import type { HassEntity } from '../types';
import { domainOf, prettyState, supportsFeature } from '../util';
import { AirRow, ClimateRow } from './ClimateRow';
import { SureButton } from '../dashboard/rows/controls';
import { useGuarded } from '../dashboard/rows/useGuarded';
import { AlarmRow, ContactRow, GarageRow, LockRow, SirenRow, ValveRow } from './doors';
import { Disc, Row, Toggle } from './Row';
import { Rail } from './Rail';
import { MediaRow } from './MediaRow';
import { useHomeActions } from './homeContext';
import { BlindPicture, FanPicture, PanePicture } from './pictures';
import { hueOf, lampColor, showsColor } from './lampColor';
import { ICON, type P, type RowProps } from './rowTypes';
import { useLineCall, useLineEntity } from './useLine';
import { isDead } from './status';

const onOff = (e: HassEntity) => (e.state === 'on' ? 'On' : e.state === 'unknown' ? 'No report yet' : 'Off');
const percent = (v: number) => (v <= 0 ? 'Off' : `${Math.round(v)}%`);

const LIVE = ['playing', 'buffering', 'paused', 'on', 'idle', 'standby', 'off'];
const rank = (state: string | undefined) => (LIVE.indexOf(state ?? '') + 99) % 99;

/** One line, whatever it is. */
export function LineRow(props: RowProps) {
  if (props.line.kind === 'media' && props.line.ids.length > 1) return <BestPlayer {...props} />;
  return <OneLine {...props} />;
}

/** One speaker, known to Home Assistant twice: follow whichever copy is doing something. */
function BestPlayer(props: RowProps) {
  const { line } = props;
  const id = useAggregate((s) => [...line.ids].sort((a, b) => rank(s[a]?.state) - rank(s[b]?.state))[0], line.ids);
  const one = useMemo(() => ({ ...line, ids: [id] }), [line, id]);
  return <OneLine {...props} line={one} />;
}

function OneLine(props: RowProps) {
  const entity = useLineEntity(props.line.ids);
  if (!entity) return null;
  if (isDead(entity) && props.line.kind !== 'energy' && props.line.kind !== 'appliance') {
    return <Row line={props.line} className="is-off" lead={<Disc on={false} label=""><i className="sh-dash" /></Disc>} state="Offline" />;
  }
  const p = { ...props, e: entity };
  switch (props.line.kind) {
    case 'light': return <LightRow {...p} />;
    case 'climate': return <ClimateRow {...p} />;
    case 'cover': return <CoverRow {...p} />;
    case 'garage': return <GarageRow {...p} />;
    case 'fan': return <FanRow {...p} />;
    case 'lock': return <LockRow {...p} />;
    case 'media': return <MediaRow {...p} />;
    case 'contact': return <ContactRow {...p} />;
    case 'camera': return null; // drawn as a picture: src/camera
    case 'alarm': return <AlarmRow {...p} />;
    case 'energy': return <EnergyRow {...p} />;
    case 'appliance': return <ApplianceRow {...p} />;
    case 'air': return <AirRow {...p} />;
    case 'robot': return <RobotRow {...p} />;
    case 'valve': return <ValveRow {...p} />;
    default: return entity.entity_id.startsWith('siren.') ? <SirenRow {...p} /> : <SwitchRow {...p} />;
  }
}

export function canDim(e: HassEntity): boolean {
  const modes = e.attributes.supported_color_modes as string[] | undefined;
  return Array.isArray(modes) ? modes.some((m) => m !== 'onoff') : e.attributes.brightness != null || e.state !== 'on';
}

function LightRow({ line, e, small }: P) {
  const call = useLineCall(line.ids);
  const [live, setLive] = useState<number | null>(null);
  const on = e.state === 'on';
  const dims = canDim(e);
  const level = on ? Math.max(1, Math.round((Number(e.attributes.brightness ?? 255) / 255) * 100)) : 0;
  const shown = live ?? level;
  const lit = shown > 0;
  const Icon = /pendant|pendulum|chandelier|ceiling/i.test(line.name) ? LampCeiling : /\blamps?\b/i.test(line.name) ? Lamp : Lightbulb;
  const flip = () => call('light', on ? 'turn_off' : 'turn_on');
  const color = showsColor(e) && hueOf(e);

  return (
    <Row
      line={line}
      className={`${lit ? 'is-lit' : ''} ${small && dims ? 'is-stacked' : ''} ${color ? 'has-hue' : ''}`}
      style={{ '--lamp': lampColor(on ? e : undefined) } as CSSProperties}
      lead={<Disc on={lit} label={`${line.name} on or off`} onToggle={flip}><Icon {...ICON} /></Disc>}
      state={dims && (e.state !== 'unknown' || live !== null) ? percent(shown) : onOff(e)}
      control={dims
        ? <Rail value={level} label={`${line.name} brightness`} text={percent} onLive={setLive}
            onSet={(v) => (v > 0 ? call('light', 'turn_on', { brightness_pct: v }) : call('light', 'turn_off'))} />
        : small ? null : <Toggle on={on} label={line.name} onToggle={flip} />}
      below={color ? (
        <Rail
          hue
          value={(color[0] / 360) * 100}
          label={`${line.name} colour`}
          text={(v) => `Hue ${Math.round(v * 3.6)}`}
          onSet={(v) => call('light', 'turn_on', { hs_color: [Math.min(359, Math.round(v * 3.6)), Math.max(60, Math.round(color[1]))] })}
        />
      ) : null}
    />
  );
}

const MOVING: Record<string, string> = { opening: 'Opening', closing: 'Closing' };
const openText = (p: number) => (p >= 100 ? 'Open' : p <= 0 ? 'Closed' : `${Math.round(p)}% open`);

function CoverRow({ line, e, small, solo }: P) {
  const call = useLineCall(line.ids);
  const [live, setLive] = useState<number | null>(null);
  const pos = Number(e.attributes.current_position ?? (e.state === 'closed' ? 0 : 100));
  const slides = supportsFeature(e, 4) && e.attributes.current_position != null;
  const shown = live ?? pos;
  const flip = () => call('cover', pos > 50 || (!slides && e.state !== 'closed') ? 'close_cover' : 'open_cover');
  const pane = /window|awning/.test(String(e.attributes.device_class ?? ''));
  const sheer = /sheer|shear|curtain/i.test(line.name);
  // A blind may follow a tap on its picture. A window that opens should not.
  const picture = pane ? <span className="sh-pic"><PanePicture open={shown > 0} /></span> : (
    <button type="button" className="sh-pic" aria-label={`${line.name} open or close`} onClick={flip}>
      <BlindPicture open={shown} sheer={sheer} big={solo} />
    </button>
  );
  const moving = MOVING[e.state];
  return (
    <Row
      line={line}
      className={`is-lit is-plain ${small ? 'is-stacked' : ''} ${solo ? 'is-solo' : ''}`}
      lead={picture}
      state={live === null && moving ? moving : slides ? openText(shown) : e.state === 'unknown' ? 'No report yet' : prettyState(e.state)}
      control={slides ? (
        <Rail value={pos} label={line.name} text={openText} atEnd onLive={setLive}
          onSet={(v) => call('cover', 'set_cover_position', { position: v })} />
      ) : (
        <div className="sh-pair">
          {moving && supportsFeature(e, 8)
            ? <button type="button" className="sh-rb" aria-label={`Stop ${line.name}`} onClick={() => call('cover', 'stop_cover')}><Square size={13} fill="currentColor" /></button>
            : <>
                <button type="button" className="sh-rb" aria-label={`Open ${line.name}`} disabled={e.state === 'open' && !e.attributes.assumed_state} onClick={() => call('cover', 'open_cover')}><ChevronUp size={18} /></button>
                <button type="button" className="sh-rb" aria-label={`Close ${line.name}`} disabled={e.state === 'closed' && !e.attributes.assumed_state} onClick={() => call('cover', 'close_cover')}><ChevronDown size={18} /></button>
              </>}
        </div>
      )}
    />
  );
}

function FanRow({ line, e, small }: P) {
  const call = useLineCall(line.ids);
  const [live, setLive] = useState<number | null>(null);
  const on = e.state === 'on';
  const speeds = supportsFeature(e, 1);
  const level = on ? Number(e.attributes.percentage ?? 100) : 0;
  const shown = live ?? level;
  const flip = () => call('fan', on ? 'turn_off' : 'turn_on');
  return (
    <Row
      line={line}
      className={`is-plain ${shown > 0 ? 'is-lit' : ''} ${small && speeds ? 'is-stacked' : ''}`}
      lead={<Disc on={shown > 0} label={`${line.name} on or off`} onToggle={flip}><FanPicture on={shown > 0} speed={speeds ? shown : undefined} /></Disc>}
      state={speeds && (e.state !== 'unknown' || live !== null) ? percent(shown) : onOff(e)}
      control={speeds
        ? <Rail value={level} label={`${line.name} speed`} text={percent} onLive={setLive}
            step={Number(e.attributes.percentage_step) || 5}
            onSet={(v) => (v > 0 ? call('fan', 'set_percentage', { percentage: v }) : call('fan', 'turn_off'))} />
        : small ? null : <Toggle on={on} label={line.name} onToggle={flip} />}
    />
  );
}

function SwitchRow({ line, e, small }: P) {
  const call = useLineCall(line.ids);
  const domain = domainOf(e.entity_id); // switch or input_boolean: both answer to the same two commands
  const on = e.state === 'on';
  const flip = () => call(domain, on ? 'turn_off' : 'turn_on');
  const guarded = useGuarded(e.entity_id); // a relay on the garage door
  const Icon = /light|lamp/i.test(line.name) ? Lightbulb : Plug;
  return (
    <Row
      line={line}
      className={on ? 'is-lit is-plain' : ''}
      lead={<Disc on={on} label={`${line.name} on or off`} onToggle={small && !guarded ? flip : undefined}><Icon {...ICON} /></Disc>}
      state={onOff(e)}
      control={guarded ? <SureButton label={on ? 'Turn off' : 'Turn on'} name={line.name} onSure={() => void flip()} /> : small ? null : <Toggle on={on} label={line.name} onToggle={flip} />}
    />
  );
}

const ROBOT: Record<string, string> = {
  docked: 'Docked', idle: 'Stopped', cleaning: 'Cleaning', returning: 'Going back', paused: 'Paused', error: 'Needs help', mowing: 'Mowing', unknown: 'No report yet',
};

/** Vacuums and mowers: send it out, or send it home. */
function RobotRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const mower = domainOf(e.entity_id) === 'lawn_mower';
  const out = ['cleaning', 'mowing', 'returning'].includes(e.state);
  const bat = Number(e.attributes.battery_level ?? NaN);
  const word = ROBOT[e.state] ?? prettyState(e.state);
  const go = () => (mower
    ? call('lawn_mower', out ? 'dock' : 'start_mowing')
    : call('vacuum', out ? 'return_to_base' : 'start'));
  const can = supportsFeature(e, mower ? (out ? 4 : 1) : out ? 16 : 8192);
  return (
    <Row
      line={line}
      className={`${out ? 'is-lit is-plain' : ''} ${e.state === 'error' ? 'is-hot' : ''}`}
      lead={<Disc on={out} label=""><Bot {...ICON} /></Disc>}
      state={Number.isFinite(bat) ? `${word}, ${Math.round(bat)}%` : word}
      control={can && e.state !== 'returning' ? <button type="button" className="sh-pill" onClick={go}>{out ? 'Dock' : 'Start'}</button> : null}
    />
  );
}

const kw = (e: HassEntity | undefined): number | null => {
  const n = Number(e?.state);
  if (!e || !Number.isFinite(n)) return null;
  return e.attributes.unit_of_measurement === 'W' ? n / 1000 : n;
};

function EnergyRow({ line }: P) {
  const { goPower } = useHomeActions();
  const use = kw(useEntity(line.ids[0]));
  const sun = kw(useEntity(line.ids[1]));
  const bat = Number(useEntity(line.ids[2])?.state);
  const bits = [
    sun !== null && sun > 0.05 ? `${sun.toFixed(1)} kW from the sun` : '',
    Number.isFinite(bat) && line.ids[2] ? `Battery ${Math.round(bat)}%` : '',
  ].filter(Boolean);
  return (
    <Row
      line={line}
      onOpen={goPower}
      lead={<Disc on={false} label=""><Zap {...ICON} /></Disc>}
      state={bits.join(', ') || 'Using now'}
      control={<span className="sh-figure">{use === null ? '–' : use.toFixed(1)}<small> kW</small></span>}
    />
  );
}

function ApplianceRow({ line, e }: P) {
  const t = Date.parse(e.state);
  const mins = Number(e.state);
  const left = Number.isFinite(mins) ? Math.round(mins) : Number.isFinite(t) ? Math.round((t - Date.now()) / 60000) : null;
  const text = left === null ? e.state : left > 0 ? (left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min left` : `${left} min left`) : 'Almost done';
  return <Row line={line} className="is-lit is-plain" lead={<Disc on label=""><WashingMachine {...ICON} /></Disc>} state={text} />;
}
