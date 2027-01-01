import { useCallback, type CSSProperties } from 'react';
import { AirVent } from 'lucide-react';
import { useAggregate, useCallService, useEntity, useHassSource } from '../hass/context';
import { formatNumber } from '../util';
import { acWords, aims, isRunning, leader, openZones, power, pressZone, zoneName, type Command } from './ac';
import { useHomeActions } from './homeContext';
import { Disc, Row, Toggle } from './Row';
import { ICON, type P } from './rowTypes';
import { TargetStepper } from './TargetStepper';

/** Sends a few commands one after the other. One that fails stops the rest: a unit must not start with its vents closed. */
export function useCommands(): (list: Command[]) => Promise<boolean> {
  const call = useCallService();
  return useCallback(async (list) => {
    try {
      for (const [service, id, data] of list) {
        const [domain, name] = service.split('.');
        await call(domain, name, data, { entity_id: id });
      }
      return true;
    } catch { return false; } // Home Assistant shows its own message
  }, [call]);
}

const LAMP: Record<string, string> = { cool: 'var(--chill)', heat: 'var(--heat)' };
/** More than these do not fit under a line: they are in the sheet. */
const MOST = 6;

/** One air conditioner for the home: the unit, its temperature, and a button for every floor or room it can reach. */
export function AcRow({ line, e, zones }: P & { zones: string[] }) {
  const source = useHassSource();
  const run = useCommands();
  const { open } = useHomeActions();
  const id = e.entity_id;
  const words = useAggregate((s) => acWords(id, zones, s), [id, ...zones]);
  const at = useAggregate((s) => leader(id, zones, s)?.entity_id ?? '', [id, ...zones]);
  const target = useEntity(at);
  const on = isRunning(e);
  const p = power(e);
  const flip = () => {
    if (!p) return;
    if (on) void run([p.off]);
    else if (openZones(zones, source.getStates()).length) void run([p.on]);
    else open(line); // nobody said which floor yet
  };
  return (
    <Row
      line={line}
      className={`has-zones ${on ? 'is-lit is-plain' : ''}`}
      style={on && LAMP[e.state] ? { '--lamp': LAMP[e.state] } as CSSProperties : undefined}
      lead={<Disc on={on} label={`${line.name} on or off`} onToggle={p ? flip : undefined}><AirVent {...ICON} /></Disc>}
      state={words}
      control={on && target && aims(e) ? <TargetStepper e={target} name={line.name} /> : p ? <Toggle on={on} label={line.name} onToggle={flip} /> : null}
      below={zones.length <= MOST ? <ZoneButtons ac={id} zones={zones} /> : null}
    />
  );
}

/** A button for each vent, pressed while air can go there. */
export function ZoneButtons({ ac, zones }: { ac: string; zones: string[] }) {
  const source = useHassSource();
  const run = useCommands();
  const look = useAggregate((s) => JSON.stringify(zones.map((z) => [zoneName(s[z], z), isRunning(s[ac]) && isRunning(s[z]), !s[z] || s[z].state === 'unavailable'])), [ac, ...zones]);
  return (
    <div className="sh-zones" role="group" aria-label="Where the air goes">
      {(JSON.parse(look) as [string, boolean, boolean][]).map(([name, on, gone], i) => (
        <button key={zones[i]} type="button" aria-pressed={on} disabled={gone} onClick={() => void run(pressZone(ac, zones, zones[i], source.getStates()))}>{name}</button>
      ))}
    </div>
  );
}

/** One vent, on the page of a room it serves. Its switch is "cool this floor", not "move a flap". */
export function ZoneRow({ line, e, ac, zones }: P & { ac: string; zones: string[] }) {
  const source = useHassSource();
  const run = useCommands();
  const unit = useEntity(ac);
  const at = useAggregate((s) => leader(ac, zones, s)?.entity_id ?? '', [ac, ...zones]);
  const target = useEntity(at);
  if (!unit) return null;
  const on = isRunning(unit) && isRunning(e);
  const now = Number(e.attributes.current_temperature ?? NaN);
  const where = zoneName(e, e.entity_id);
  const to = on && target && aims(unit) ? `, ${formatNumber(Number(target.attributes.temperature))}°` : '';
  const flip = () => void run(pressZone(ac, zones, e.entity_id, source.getStates()));
  return (
    <Row
      line={line}
      className={on ? 'is-lit is-plain' : ''}
      style={on && LAMP[unit.state] ? { '--lamp': LAMP[unit.state] } as CSSProperties : undefined}
      lead={<Disc on={on} label={`${line.name}, ${where}, on or off`} onToggle={flip}><AirVent {...ICON} /></Disc>}
      state={on ? `On for ${where}${to}` : `Off for ${where}${Number.isFinite(now) ? `, ${formatNumber(now)}° now` : ''}`}
      control={<Toggle on={on} label={`${line.name}, ${where}`} onToggle={flip} />}
    />
  );
}
