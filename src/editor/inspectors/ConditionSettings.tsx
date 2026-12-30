import type { HassEntities } from '../../types';
import { domainOf, prettyState } from '../../util';
import { numeric, stateWords } from '../pickerModel';
import type { Condition } from '../types';
import { DeviceChoice } from './DeviceList';
import { Num, Pick } from './controls';

const STATES: Record<string, string[]> = {
  lock: ['locked', 'unlocked'], cover: ['open', 'closed'], person: ['home', 'not_home'], device_tracker: ['home', 'not_home'],
  media_player: ['playing', 'paused', 'idle', 'off'], climate: ['heat', 'cool', 'auto', 'off'], sun: ['above_horizon', 'below_horizon'],
  alarm_control_panel: ['disarmed', 'armed_home', 'armed_away', 'armed_night', 'triggered'],
};

type Test = 'is' | 'above' | 'below';

/** Show the card only while something is true, such as "the back door is open". */
export function ConditionSettings({ condition, states, onChange }: {
  condition: Condition | undefined; states: HassEntities; onChange: (next: Condition | undefined) => void;
}) {
  const id = condition?.entity;
  const e = id ? states[id] : undefined;
  const number = numeric(e) || condition?.above != null || condition?.below != null;
  const test: Test = condition?.above != null ? 'above' : condition?.below != null ? 'below' : 'is';
  const saved = Array.isArray(condition?.state) ? condition.state[0] : condition?.state;
  const choices = [...new Set([...(STATES[domainOf(id ?? '')] ?? ['on', 'off']), ...(e ? [e.state] : []), ...(saved ? [saved] : [])])];

  const start = (entity: string) => {
    const now = states[entity];
    onChange(numeric(now) ? { entity, above: Math.round(Number(now.state)) } : { entity, state: now?.state ?? 'on' });
  };
  return (
    <>
      <DeviceChoice id={id} label="Show this card only when" title="Watch which device?" empty="Always show it" states={states} onPick={start} onClear={() => onChange(undefined)} />
      {id && (
        <div className="simui-pair">
          <Pick<Test>
            label="Test"
            value={test}
            options={[{ value: 'is', label: 'is' }, ...(number ? [{ value: 'above' as const, label: 'is above' }, { value: 'below' as const, label: 'is below' }] : [])]}
            onChange={(t) => onChange(t === 'is' ? { entity: id, state: e?.state ?? 'on' } : { entity: id, [t]: condition?.above ?? condition?.below ?? (Number(e?.state) || 0) })}
          />
          {test === 'is'
            ? <Pick label="State" value={saved ?? ''} options={choices.map((s) => ({ value: s, label: e ? stateWords({ ...e, state: s }) : prettyState(s) }))} onChange={(state) => onChange({ entity: id, state })} />
            : <Num key={id + test} label="Value" value={condition?.[test]} onChange={(n) => { if (n != null) onChange({ entity: id, [test]: n }); }} />}
        </div>
      )}
    </>
  );
}
