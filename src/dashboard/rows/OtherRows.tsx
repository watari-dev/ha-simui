import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bot, Check, Droplet, Home, MapPin, Pause, Play, Plug, Power, ScrollText, Sparkles, Volume2, VolumeX, Zap,
} from 'lucide-react';
import { useCallService } from '../../hass/context';
import type { Line } from '../../home/model';
import { Rail } from '../../home/Rail';
import { Disc, Row, Toggle } from '../../home/Row';
import { useLineCall } from '../../home/useLine';
import type { HassEntity } from '../../types';
import { clamp, domainOf, formatNumber, prettyState, relativeTime, stepText, supportsFeature } from '../../util';
import { Pick, Stepper, SureButton } from './controls';

export interface RowProps { line: Line; e: HassEntity }
const ICON = { size: 19, strokeWidth: 2 } as const;
const percent = (v: number) => (v <= 0 ? 'Off' : `${Math.round(v)}%`);

/** On and off, only from the toggle itself. `careful` asks first, for servers; `guarded` too, for what opens a door. */
export function SwitchRow({ line, e, careful, guarded }: RowProps & { careful?: boolean; guarded?: boolean }) {
  const call = useLineCall(line.ids);
  const on = e.state === 'on';
  const flip = () => call('homeassistant', on ? 'turn_off' : 'turn_on');
  const Icon = domainOf(e.entity_id) === 'automation' ? Bot : e.attributes.device_class === 'outlet' ? Plug : Power;
  return (
    <Row
      line={line}
      className={on ? 'is-lit is-plain' : ''}
      lead={<Disc on={on} label=""><Icon {...ICON} /></Disc>}
      state={e.state === 'unknown' ? 'No report yet' : careful ? (on ? 'Running' : 'Stopped') : on ? 'On' : 'Off'}
      control={careful || guarded
        ? <SureButton label={careful ? (on ? 'Stop' : 'Start') : on ? 'Turn off' : 'Turn on'} name={line.name} onSure={flip} />
        : <Toggle on={on} label={line.name} onToggle={flip} />}
    />
  );
}

/** Scenes, scripts and buttons: one tap runs it, and the button says so. One that opens a door asks first. */
export function RunRow({ line, e, guarded }: RowProps & { guarded?: boolean }) {
  const call = useCallService();
  const domain = domainOf(e.entity_id);
  const [said, setSaid] = useState<'' | 'busy' | 'done' | 'failed'>('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (said !== 'done' && said !== 'failed') return;
    const t = window.setTimeout(() => setSaid(''), 2200);
    return () => window.clearTimeout(t);
  }, [said]);

  const press = domain === 'button' || domain === 'input_button';
  const go = async () => {
    setSaid('busy');
    const ok = await Promise.resolve(call(domain, press ? 'press' : 'turn_on', {}, { entity_id: e.entity_id })).then(() => true, () => false);
    if (alive.current) setSaid(ok ? 'done' : 'failed');
  };
  // A scene's and a button's state is the time it was last used.
  const last = relativeTime(domain === 'script' ? (e.attributes.last_triggered as string | undefined) : e.state);
  const running = domain === 'script' && e.state === 'on';
  const Icon = domain === 'scene' ? Sparkles : domain === 'script' ? ScrollText : Zap;
  return (
    <Row
      line={line}
      lead={<Disc on={false} label=""><Icon {...ICON} /></Disc>}
      state={running ? 'Running' : last ? `Used ${last}` : 'Not used yet'}
      control={guarded && !said ? <SureButton label={press ? 'Press' : 'Run'} name={line.name} onSure={() => void go()} /> : (
        <button type="button" className={`sh-pill simui-run${said === 'done' ? ' is-done' : ''}`} aria-label={`${press ? 'Press' : 'Run'} ${line.name}`} disabled={said === 'busy' || (guarded && !!said)} onClick={() => void go()}>
          <span aria-live="polite">{said === 'done' ? <><Check size={15} strokeWidth={2.4} />Done</> : said === 'failed' ? 'Failed' : press ? 'Press' : 'Run'}</span>
        </button>
      )}
    />
  );
}

export function NumberRow({ line, e }: RowProps) {
  const call = useLineCall(line.ids);
  const [live, setLive] = useState<number | null>(null);
  const a = e.attributes;
  const min = Number(a.min ?? 0);
  const max = Number(a.max ?? 100);
  const step = Number(a.step) || 1;
  const unit = a.unit_of_measurement ? ` ${a.unit_of_measurement}` : '';
  const value = Number(e.state);
  const set = (v: number) => call(domainOf(e.entity_id), 'set_value', { value: v });
  // The slider knows 0 to 100, so it only fits a range with few enough steps.
  const slides = a.mode !== 'box' && max > min && (max - min) / step <= 100;
  const at = (p: number) => clamp(Number((min + Math.round(((max - min) * p) / 100 / step) * step).toFixed(4)), min, max);
  const text = (p: number) => `${stepText(at(p), step)}${unit}`;
  return (
    <Row
      line={line}
      className={slides ? 'is-lit is-plain' : ''}
      lead={<Disc on={false} label=""><Zap {...ICON} /></Disc>}
      state={live === null ? `${stepText(value, step)}${unit}` : text(live)}
      control={slides
        ? <Rail value={((value - min) / (max - min)) * 100} label={line.name} text={text} atEnd onLive={setLive} onSet={(p) => set(at(p))} />
        : <Stepper name={line.name} value={value} step={step} min={min} max={max} onSet={set} />}
    />
  );
}

export function SelectRow({ line, e }: RowProps) {
  const call = useLineCall(line.ids);
  const options = (e.attributes.options as string[] | undefined) ?? [];
  return (
    <Row
      line={line}
      lead={<Disc on={false} label=""><ScrollText {...ICON} /></Disc>}
      state={prettyState(e.state)}
      control={options.length ? <Pick name={line.name} value={e.state} options={options} onPick={(option) => call(domainOf(e.entity_id), 'select_option', { option })} /> : null}
    />
  );
}

const Round = ({ name, onClick, children }: { name: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" className="sh-rb" aria-label={name} onClick={onClick}>{children}</button>
);

export function VacuumRow({ line, e }: RowProps) {
  const call = useLineCall(line.ids);
  const busy = e.state === 'cleaning' || e.state === 'returning';
  const stop = supportsFeature(e, 4) ? 'pause' : 'stop';
  return (
    <Row
      line={line}
      className={busy ? 'is-lit is-plain' : e.state === 'error' ? 'is-hot' : ''}
      lead={<Disc on={busy} label=""><Bot {...ICON} /></Disc>}
      state={prettyState(e.state)}
      control={(
        <div className="sh-pair">
          {busy
            ? <Round name={`Pause ${line.name}`} onClick={() => call('vacuum', stop)}><Pause size={16} fill="currentColor" strokeWidth={0} /></Round>
            : <Round name={`Start ${line.name}`} onClick={() => call('vacuum', 'start')}><Play size={16} fill="currentColor" strokeWidth={0} /></Round>}
          {supportsFeature(e, 16) && e.state !== 'docked' && <Round name={`Send ${line.name} home`} onClick={() => call('vacuum', 'return_to_base')}><Home size={16} /></Round>}
        </div>
      )}
    />
  );
}

export function WaterHeaterRow({ line, e }: RowProps) {
  const call = useLineCall(line.ids);
  const a = e.attributes;
  const now = Number(a.current_temperature);
  const modes = (a.operation_list as string[] | undefined) ?? [];
  const on = e.state !== 'off';
  return (
    <Row
      line={line}
      className={`${on ? 'is-lit is-plain' : ''} ${modes.length > 1 ? 'has-below' : ''}`}
      lead={<Disc on={on} label=""><Droplet {...ICON} /></Disc>}
      state={`${prettyState(e.state)}${a.current_temperature != null && Number.isFinite(now) ? `, ${formatNumber(now)}° now` : ''}`}
      control={a.temperature != null && supportsFeature(e, 1)
        ? <Stepper name={line.name} value={Number(a.temperature)} step={Number(a.target_temp_step) || 1} min={Number(a.min_temp ?? 30)} max={Number(a.max_temp ?? 80)} unit="°"
            onSet={(temperature) => call('water_heater', 'set_temperature', { temperature })} />
        : null}
      below={modes.length > 1
        ? <div className="simui-below"><Pick name={`${line.name} mode`} value={e.state} options={modes} onPick={(m) => call('water_heater', 'set_operation_mode', { operation_mode: m })} /></div>
        : null}
    />
  );
}

export function PersonRow({ line, e }: RowProps) {
  const home = e.state === 'home';
  const since = relativeTime(e.last_changed);
  const pic = e.attributes.entity_picture as string | undefined;
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <Row
      line={line}
      className={home ? 'is-lit is-plain' : ''}
      lead={pic && broken !== pic
        ? <img className="sh-art is-round" src={pic} alt="" onError={() => setBroken(pic)} />
        : <Disc on={home} label="">{home ? <Home {...ICON} /> : <MapPin {...ICON} />}</Disc>}
      state={`${home ? 'Home' : e.state === 'not_home' ? 'Away' : prettyState(e.state)}${since ? `, ${since}` : ''}`}
    />
  );
}

/** A player as a volume slider, for walls of sliders. */
export function VolumeRow({ line, e }: RowProps) {
  const call = useLineCall(line.ids);
  const [live, setLive] = useState<number | null>(null);
  const mute = !!e.attributes.is_volume_muted;
  const has = e.attributes.volume_level != null;
  const v = has && !mute ? Math.round(Number(e.attributes.volume_level) * 100) : 0;
  const shown = live ?? v;
  return (
    <Row
      line={line}
      className={`is-plain ${shown > 0 ? 'is-lit' : ''}`}
      lead={<Disc on={shown > 0} label={`${line.name} ${mute ? 'sound on' : 'mute'}`} onToggle={() => call('media_player', 'volume_mute', { is_volume_muted: !mute })}>{mute ? <VolumeX {...ICON} /> : <Volume2 {...ICON} />}</Disc>}
      state={mute ? 'Muted' : has ? `Volume ${percent(shown).toLowerCase()}` : prettyState(e.state)}
      control={has ? <Rail value={v} label={`${line.name} volume`} text={percent} onLive={setLive} onSet={(p) => { if (mute && p > 0) void call('media_player', 'volume_mute', { is_volume_muted: false }); call('media_player', 'volume_set', { volume_level: p / 100 }); }} /> : null}
    />
  );
}

export function UpdateRow({ line, e }: RowProps) {
  const a = e.attributes;
  const ready = e.state === 'on';
  return (
    <Row
      line={line}
      lead={<Disc on={false} label=""><Zap {...ICON} /></Disc>}
      state={a.in_progress ? 'Updating' : ready ? `${a.latest_version ?? 'New version'} is ready${a.installed_version ? `, you have ${a.installed_version}` : ''}` : `Up to date${a.installed_version ? `, ${a.installed_version}` : ''}`}
    />
  );
}
