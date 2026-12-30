import type { HassEntity } from '../../types';
import { domainOf, prettyState } from '../../util';
import { useAct } from '../../components/useAct';
import { Body, Headline, Line, Pick, optionsOf } from './parts';
import { can, isGone, reading, stateWords } from './words';

const VACUUM = { START: 8192, PAUSE: 4, STOP: 8, HOME: 16, SPEED: 32, LOCATE: 512, SPOT: 1024 };
const MOWER = { START: 1, PAUSE: 2, HOME: 4 };

/** Robot vacuums and lawn mowers: start, pause, go home. */
export function RobotDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const mower = domainOf(e.entity_id) === 'lawn_mower';
  const a = e.attributes;
  const feat = mower ? MOWER : VACUUM;
  const busy = e.state === 'cleaning' || e.state === 'mowing';
  const home = e.state === 'docked';
  const battery = a.battery_level == null ? '' : `Battery ${reading(Number(a.battery_level))}%`;
  const go = (vacuum: string, other: string) => () => void act(mower ? `lawn_mower.${other}` : `vacuum.${vacuum}`);

  return (
    <Body e={e} problem={problem} more={{ omit: ['battery_level', 'fan_speed', 'fan_speed_list'] }}>
      <Headline e={e} sub={battery || undefined} words={e.state === 'error' && a.error ? prettyState(String(a.error)) : stateWords(e)} />
      {!isGone(e) && (
        <>
          <div className="sd-buttons">
            {!busy && can(e, feat.START) && <button type="button" className="sh-pill is-strong" onClick={go('start', 'start_mowing')}>{e.state === 'paused' ? 'Carry on' : 'Start'}</button>}
            {busy && can(e, feat.PAUSE) && <button type="button" className="sh-pill is-strong" onClick={go('pause', 'pause')}>Pause</button>}
            {!mower && busy && !can(e, VACUUM.PAUSE) && can(e, VACUUM.STOP) && <button type="button" className="sh-pill is-strong" onClick={go('stop', '')}>Stop</button>}
            {can(e, feat.HOME) && <button type="button" className="sh-pill" disabled={home || e.state === 'returning'} onClick={go('return_to_base', 'dock')}>Go home</button>}
          </div>
          {!mower && (
            <div className="sd-lines">
              {can(e, VACUUM.SPEED) && <Pick name="Suction" value={a.fan_speed as string} options={optionsOf(a.fan_speed_list, prettyState)} onPick={(v) => act('vacuum.set_fan_speed', { fan_speed: v })} />}
              {can(e, VACUUM.SPOT) && !busy && <Line name="Clean this spot"><button type="button" className="sh-pill" onClick={go('clean_spot', '')}>Start here</button></Line>}
              {can(e, VACUUM.LOCATE) && <Line name="Can't find it?"><button type="button" className="sh-pill" onClick={go('locate', '')}>Make a sound</button></Line>}
            </div>
          )}
        </>
      )}
    </Body>
  );
}
