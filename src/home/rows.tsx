import { useMemo, useState, type CSSProperties } from 'react';
import {
  Blinds, Bot, ChevronDown, ChevronUp, Lamp, LampCeiling, Lightbulb, Plug, Square, WashingMachine, Zap,
} from 'lucide-react';
import { useAggregate, useEntity, useHassSource } from '../hass/context';
import type { HassEntity } from '../types';
import { domainOf, prettyState, supportsFeature } from '../util';
import { AcRow, ZoneRow } from './AcRow';
import { AirRow, ClimateRow } from './ClimateRow';
import { FanRow } from './FanRow';
import { kinFor } from './kin';
import { useGuesses } from './useGuesses';
import { SureButton } from '../dashboard/rows/controls';
import { useGuarded } from '../dashboard/rows/useGuarded';
import { AlarmRow, ContactRow, GarageRow, LockRow, SirenRow, ValveRow } from './doors';
import { Disc, Row, Toggle } from './Row';
import { Rail } from './Rail';
import { MediaRow } from './MediaRow';
import { useHomeActions } from './homeContext';
import { BlindPicture, PanePicture } from './pictures';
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
    case 'climate': return <AnyClimate {...p} />;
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

/** A thermostat may be only one part of a machine, also on a card somebody made with it. */
function AnyClimate(p: P) {
  const kin = kinFor(useHassSource());
  const id = p.e.entity_id;
  const fan = kin.fanOf.get(id);
  const line = useMemo(() => (fan ? { ...p.line, kind: 'fan' as const, ids: [fan], heater: id } : p.line), [p.line, fan, id]);
  if (fan) return <OneLine line={line} />;
  const zones = kin.zonesOf.get(id);
  if (zones) return <AcRow {...p} zones={zones} />;
  const ac = kin.acOf.get(id);
  return ac ? <ZoneRow {...p} ac={ac} zones={kin.zonesOf.get(ac)!} /> : <ClimateRow {...p} />;
}

export function canDim(e: HassEntity): boolean {
  const modes = e.attributes.supported_color_modes as string[] | undefined;
  return Array.isArray(modes) ? modes.some((m) => m !== 'onoff') : e.attributes.brightness != null || e.state !== 'on';
}

function LightRow({ line, e }: P) {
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
      className={`${lit ? 'is-lit' : ''} ${color ? 'has-hue' : ''}`}
      style={{ '--lamp': lampColor(on ? e : undefined) } as CSSProperties}
      lead={<Disc on={lit} label={`${line.name} on or off`} onToggle={flip}><Icon {...ICON} /></Disc>}
      state={dims && (e.state !== 'unknown' || live !== null) ? percent(shown) : onOff(e)}
      control={dims
        ? <Rail value={level} label={`${line.name} brightness`} text={percent} onLive={setLive}
            onSet={(v) => (v > 0 ? call('light', 'turn_on', { brightness_pct: v }) : call('light', 'turn_off'))} />
        : <Toggle on={on} label={line.name} onToggle={flip} />}
      below={color ? (
        <Rail
          hue
          value={(color[0] / 360) * 100}
          label={`${line.name} colour`}
          text={(v) => `Hue ${Math.round(v * 3.6)}`}
          onSet={(v) => call('light', 'turn_on', { hs_color: [Math.min(359, Math.round(v * 3.6)), Math.max(20, Math.round(color[1]))] })}
        />
      ) : null}
    />
  );
}

const MOVING: Record<string, string> = { opening: 'Opening', closing: 'Closing' };
const openText = (p: number) => (p >= 100 ? 'Open' : p <= 0 ? 'Closed' : `${Math.round(p)}% open`);

function CoverRow({ line, e }: P) {
  const call = useLineCall(line.ids);
  const [live, setLive] = useState<number | null>(null);
  const pos = Number(e.attributes.current_position ?? (e.state === 'closed' ? 0 : 100));
  const unsure = useGuesses(line.ids);
  const slides = !unsure && supportsFeature(e, 4) && e.attributes.current_position != null;
  const shown = live ?? pos;
  // The same as in Home Assistant and in the menu: whatever is not shut, shuts.
  const flip = () => call('cover', e.state === 'closed' ? 'open_cover' : 'close_cover');
  const pane = /window|awning/.test(String(e.attributes.device_class ?? ''));
  const sheer = /sheer|shear|curtain/i.test(line.name);
  // A blind may follow a tap on its picture. A window that opens should not.
  // No picture of a blind that nobody knows the place of.
  const picture = unsure ? <Disc on={false} label=""><Blinds {...ICON} /></Disc> : pane ? <span className="sh-pic"><PanePicture open={shown > 0} /></span> : (
    <button type="button" className="sh-pic" aria-label={`${line.name} open or close`} onClick={flip}>
      <BlindPicture open={shown} sheer={sheer} />
    </button>
  );
  const moving = MOVING[e.state];
  const stop = <button type="button" className="sh-rb" aria-label={`Stop ${line.name}`} onClick={() => call('cover', 'stop_cover')}><Square size={13} fill="currentColor" /></button>;
  return (
    <Row
      line={line}
      className="is-lit is-plain"
      lead={picture}
      state={live === null && moving ? moving : unsure ? 'Position unknown' : slides ? openText(shown) : e.state === 'unknown' ? 'No report yet' : prettyState(e.state)}
      control={slides && moving && live === null && supportsFeature(e, 8) ? stop : slides ? (
        <Rail value={pos} label={line.name} text={openText} atEnd onLive={setLive}
          onSet={(v) => call('cover', 'set_cover_position', { position: v })} />
      ) : (
        <div className="sh-pair">
          {moving && supportsFeature(e, 8) ? stop : <>
            <button type="button" className="sh-rb" aria-label={`Open ${line.name}`} disabled={e.state === 'open' && !unsure} onClick={() => call('cover', 'open_cover')}><ChevronUp size={18} /></button>
            {unsure && supportsFeature(e, 8) && stop}
            <button type="button" className="sh-rb" aria-label={`Close ${line.name}`} disabled={e.state === 'closed' && !unsure} onClick={() => call('cover', 'close_cover')}><ChevronDown size={18} /></button>
          </>}
        </div>
      )}
    />
  );
}

function SwitchRow({ line, e }: P) {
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
      lead={<Disc on={on} label=""><Icon {...ICON} /></Disc>}
      state={onOff(e)}
      control={guarded ? <SureButton label={on ? 'Turn off' : 'Turn on'} name={line.name} onSure={() => void flip()} /> : <Toggle on={on} label={line.name} onToggle={flip} />}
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
    Number.isFinite(bat) && line.ids[2] ? `battery ${Math.round(bat)}%` : '',
  ].filter(Boolean).join(', ');
  return (
    <Row
      line={line}
      onOpen={goPower}
      lead={<Disc on={false} label=""><Zap {...ICON} /></Disc>}
      state={bits ? bits[0].toUpperCase() + bits.slice(1) : 'Using now'}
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
