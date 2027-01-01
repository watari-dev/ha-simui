import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Power } from 'lucide-react';
import { Ring, TempDial } from '../../components/TempDial';
import { DOING, MODE } from '../../dashboard/detail/words';
import { useAggregate, useEntity, useHassSource } from '../../hass/context';
import type { HassEntity } from '../../types';
import { formatNumber, prettyState } from '../../util';
import { acWords, aims, isRunning, leader, openZones, power, tintOf } from '../ac';
import { useCommands, ZoneButtons } from '../AcRow';
import { useHomeActions } from '../homeContext';
import type { HomeModel } from '../model';
import { indoors, placedName, roomsOf, type Placed } from '../now';
import { isDead } from '../status';
import { rangeOf, TargetStepper } from '../TargetStepper';
import { useHold, useLineCall } from '../useLine';

const NONE: string[] = [];
/** More zones than these are in the sheet. */
const ZONES = 4;
const TINT = { heat: 'var(--heat)', cool: 'var(--chill)', plain: 'var(--muted)', off: 'var(--muted)' };

/**
 * The heating or the air conditioner people reach for: the whole home's, or one room's.
 * `as`: a dial beside the camera, or on a phone a number: in a square, or across the page.
 */
export function AirStage({ model, p, as }: { model: HomeModel; p: Placed; as: 'dial' | 'square' | 'wide' }) {
  const { line } = p;
  const source = useHassSource();
  const run = useCommands();
  const { open, menu } = useHomeActions();
  const zones = line.zones ?? NONE;
  const id = line.ids[0];
  const e = useEntity(id);
  const at = useAggregate((s) => (zones.length ? leader(id, zones, s)?.entity_id ?? '' : id), [id, ...zones]);
  const aim = useEntity(at);
  const air = useAggregate((s) => (zones.length ? acWords(id, zones, s) : ''), [id, ...zones]);
  // Some units have no thermometer of their own: then the home's.
  const rooms = useMemo(() => roomsOf(model).flatMap((r) => r.temperatures), [model]);
  const home = useAggregate((s) => (Number.isFinite(Number(s[id]?.attributes.current_temperature ?? NaN)) ? '' : String(indoors(model, s) ?? '')), [id, ...rooms]);
  const call = useLineCall(useMemo(() => [at || id], [at, id]));
  const hold = useHold((x, y) => menu(x, y, line));
  if (!e) return null;

  const name = placedName(p);
  const gone = isDead(e);
  const on = isRunning(e);
  const flips = gone ? null : power(e);
  const flip = () => {
    if (!flips) return;
    if (on) void run([flips.off]);
    else if (!zones.length || openZones(zones, source.getStates()).length) void run([flips.on]);
    else open(line); // nobody said which floor yet
  };
  const a = e.attributes;
  const now = Number(a.current_temperature ?? NaN);
  const action = String(a.hvac_action ?? '');
  const doing = gone ? 'Offline' : e.state === 'unknown' ? 'No report yet' : !on ? 'Off' : DOING[action] ?? MODE[e.state] ?? prettyState(e.state);
  const tint = gone ? 'off' : tintOf(e);
  const target = on && aims(e) && aim && aim.attributes.temperature != null ? Number(aim.attributes.temperature) : null;
  const range = on && aims(e) ? rangeOf(e) : null;
  const known = Number.isFinite(now);
  // The big number is the one to change, and while there is none the room's own.
  const around = known ? now : home ? Number(home) : null;
  const say = target !== null ? (around === null ? doing : `${doing}, ${formatNumber(around)}° now`) : !known && around !== null ? `Inside now. ${doing}` : doing;
  const where = zones.length ? (on ? air.split(', ').slice(1).join(', ') || air : name) : name;
  const turn = flips && <button type="button" className="sh-rb sh-power" aria-pressed={on} aria-label={`${name} on or off`} onClick={flip}><Power size={17} strokeWidth={2.2} /></button>;
  const more = zones.length > 0 && (zones.length <= ZONES ? <ZoneButtons ac={id} zones={zones} /> : <div className="sh-zones"><button type="button" onClick={() => open(line)}>{zones.length} zones</button></div>);
  const card = (inside: ReactNode) => (
    <section className={`sh-big sh-air is-${as} is-${tint}`} style={{ '--tint': TINT[tint] } as CSSProperties} aria-label={name} {...hold.handlers}>{inside}{turn}{more}</section>
  );
  const number = target ?? around;
  const steps = range ? <TargetStepper e={e} name={name} /> : target !== null && as !== 'dial' ? <TargetStepper e={aim!} name={name} /> : null;

  if (as !== 'dial') {
    return card(
      <>
        <button type="button" className="sh-airsay" onClick={() => open(line)}>
          {target === null && number !== null && <b>{`${formatNumber(number)}°`}</b>}
          <span>{say}</span>
          <small>{where}</small>
        </button>
        {steps}
      </>,
    );
  }
  if (target !== null && aim) {
    const t = aim.attributes;
    const max = Number(t.max_temp ?? 35);
    return card(
      <TempDial
        value={target}
        min={Number(t.min_temp ?? 7)}
        max={max}
        step={Number(t.target_temp_step) || (max > 50 ? 1 : 0.5)}
        now={around}
        tint={tint}
        say={say}
        name={name}
        onOpen={() => open(line)}
        foot={<button type="button" className="sh-dialname" tabIndex={-1} onClick={() => open(line)}>{where}</button>}
        onSet={(v) => call('climate', 'set_temperature', { temperature: v })}
      />,
    );
  }
  return card(
    <div className="sd-dial is-off">
      <div className="sd-dial-face">
        <Ring />
        <button type="button" className="sd-dial-mid" aria-label={`${name}: ${say}${around === null ? '' : `, ${formatNumber(around)}° now`}`} onClick={() => open(line)}>{number !== null && <b>{`${formatNumber(number)}°`}</b>}<span>{say}</span></button>
      </div>
      <div className="sd-dial-buttons">{steps ?? <button type="button" className="sh-dialname" tabIndex={-1} onClick={() => open(line)}>{where}</button>}</div>
    </div>,
  );
}

/** The one that stays on Home: the whole home's first, then one that is on. Chosen once, so it does not jump about. */
export function firstAir(all: Placed[], on: (e: HassEntity | undefined) => boolean, s: Record<string, HassEntity>): Placed | undefined {
  return all.find((p) => p.line.zones) ?? all.find((p) => !p.room && !isDead(s[p.line.ids[0]])) ?? all.find((p) => on(s[p.line.ids[0]])) ?? all.find((p) => !isDead(s[p.line.ids[0]])) ?? all[0];
}
