import { useAggregate, useEntity, useHassSource } from '../../hass/context';
import { Stepper } from '../../components/Controls';
import { useAct } from '../../components/useAct';
import { aims, isRunning, leader, openZones, pressZone, zoneName } from '../../home/ac';
import { useCommands } from '../../home/AcRow';
import { formatNumber } from '../../util';
import { Line, Switch } from './parts';
import { can, isGone } from './words';

/** Under an air conditioner: every floor or room it reaches, with its own temperature where it has one. */
export function ZoneLines({ ac, zones }: { ac: string; zones: string[] }) {
  const none = useAggregate((s) => isRunning(s[ac]) && !openZones(zones, s).length, [ac, ...zones]);
  return (
    <div className="sd-lines" role="group" aria-label="Where the air goes">
      {none && <p className="sd-sub">Every vent is closed. Choose where the air should go.</p>}
      {zones.map((z) => <Zone key={z} id={z} ac={ac} zones={zones} />)}
    </div>
  );
}

function Zone({ id, ac, zones }: { id: string; ac: string; zones: string[] }) {
  const source = useHassSource();
  const run = useCommands();
  const e = useEntity(id);
  const { act } = useAct(id);
  const unit = useEntity(ac);
  const leads = useAggregate((s) => leader(ac, zones, s)?.entity_id === id, [ac, ...zones]);
  if (!e || !unit) return null;
  const name = zoneName(e, id);
  const a = e.attributes;
  const on = isRunning(unit) && isRunning(e);
  const now = a.current_temperature == null ? '' : `${formatNumber(Number(a.current_temperature))}° now`;
  // The zone the unit follows is already on the big dial.
  const own = on && !leads && aims(unit) && a.temperature != null && can(e, 1);
  return (
    <>
      <Line name={name} sub={isGone(e) ? 'Offline' : now || undefined}>
        {!isGone(e) && <Switch on={on} label={name} onSet={() => run(pressZone(ac, zones, id, source.getStates()))} />}
      </Line>
      {own && (
        <Line name={`${name} to`}>
          <Stepper label={`${name} to`} value={Number(a.temperature)} min={Number(a.min_temp ?? 7)} max={Number(a.max_temp ?? 35)} step={Number(a.target_temp_step) || 0.5} onSet={(v) => act('climate.set_temperature', { temperature: v })} />
        </Line>
      )}
    </>
  );
}
