import { useMemo } from 'react';
import type { HassEntity } from '../types';
import { useAggregate, useEntity } from '../hass/context';
import { Members, parseSet } from '../home/SetSheet';
import { useLineEntity } from '../home/useLine';
import { domainOf } from '../util';
import { AlarmDetail } from './detail/AlarmDetail';
import { BasicDetail, SirenDetail } from './detail/BasicDetail';
import { ClimateDetail } from './detail/ClimateDetail';
import { CoverDetail } from './detail/CoverDetail';
import { FanDetail } from './detail/FanDetail';
import { NumberDetail, RunDetail, SelectDetail, TextDetail } from './detail/HelperDetail';
import { PersonDetail, UpdateDetail, WeatherDetail } from './detail/InfoDetail';
import { LightDetail } from './detail/LightDetail';
import { LockDetail } from './detail/LockDetail';
import { MediaDetail } from './detail/MediaDetail';
import { Below } from './detail/parts';
import { RobotDetail } from './detail/RobotDetail';
import { BinaryDetail, SensorDetail } from './detail/SensorDetail';
import { CalendarDetail, CounterDetail, DateTimeDetail, TimerDetail, TodoDetail } from './detail/WhenDetail';
import { HumidifierDetail, WaterHeaterDetail } from './detail/WaterDetail';
import { isBlank } from '../home/status';
import { can } from './detail/words';
import { useGuarded } from './rows/useGuarded';

type Sheet = (p: { e: HassEntity }) => React.ReactNode;

const SHEETS: Record<string, Sheet> = {
  light: LightDetail, climate: ClimateDetail, cover: CoverDetail, valve: CoverDetail, lock: LockDetail, media_player: MediaDetail, alarm_control_panel: AlarmDetail,
  fan: FanDetail, vacuum: RobotDetail, lawn_mower: RobotDetail, humidifier: HumidifierDetail, water_heater: WaterHeaterDetail, siren: SirenDetail,
  sensor: SensorDetail, binary_sensor: BinaryDetail, select: SelectDetail, input_select: SelectDetail, number: NumberDetail, input_number: NumberDetail,
  text: TextDetail, input_text: TextDetail, scene: RunDetail, script: RunDetail, button: RunDetail, input_button: RunDetail,
  person: PersonDetail, device_tracker: PersonDetail, weather: WeatherDetail, update: UpdateDetail,
  date: DateTimeDetail, time: DateTimeDetail, datetime: DateTimeDetail, input_datetime: DateTimeDetail, calendar: CalendarDetail, todo: TodoDetail,
  timer: TimerDetail, counter: CounterDetail,
};

/** What a sheet holds: one device, or the several devices behind one line. */
export function DetailContent({ entityId }: { entityId: string }) {
  const set = useMemo(() => parseSet(entityId), [entityId]);
  return set ? <SetDetail ids={set.ids} /> : <OneDetail entityId={entityId} />;
}

function OneDetail({ entityId }: { entityId: string }) {
  const e = useEntity(entityId);
  if (!e) return <div className="sh sd"><p className="sd-say">Not here any more</p><p className="sd-sub">It was renamed or removed in Home Assistant.</p></div>;
  const Sheet = SHEETS[domainOf(entityId)] ?? BasicDetail;
  const members = e.attributes.entity_id as string[] | undefined;
  return (
    <Below.Provider value={Array.isArray(members) && members.length > 1 ? <Members ids={members} /> : null}>
      <Sheet key={entityId} e={e} />
    </Below.Provider>
  );
}

/** Lamps, blinds, fans or switches that share a line: one control for all, then each one. */
function SetDetail({ ids }: { ids: string[] }) {
  const e = useLineEntity(ids);
  const on = useAggregate((s) => ids.filter((id) => s[id]?.state === 'on').length, ids);
  const domain = domainOf(ids[0]);
  const guarded = useGuarded(ids);
  const same = ids.every((id) => domainOf(id) === domain);
  const silent = useAggregate((s) => ids.every((id) => isBlank(s[id])), ids);
  const lit = silent ? 'Offline' : on === 0 ? 'All off' : on === ids.length ? `All ${on} on` : `${on} of ${ids.length} on`;
  const each = <Members ids={ids} />;
  const all = e && same && (
    domain === 'light' ? <LightDetail e={e} ids={ids} lit={lit} />
      : domain === 'fan' && can(e, 1) ? <FanDetail e={e} ids={ids} />
        : domain === 'cover' && !guarded ? <CoverDetail e={e} ids={ids} />
          : domain === 'switch' && !guarded ? <BasicDetail e={e} ids={ids} /> : null
  );
  return all ? <Below.Provider value={each}>{all}</Below.Provider> : each;
}
