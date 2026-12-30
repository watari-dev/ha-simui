import { useState } from 'react';
import { Shield, ShieldCheck } from 'lucide-react';
import type { HassEntity } from '../../types';
import { Segment } from '../../components/Controls';
import { Slide } from '../../components/Slide';
import { useAct } from '../../components/useAct';
import { CodePad, codeKind, useCode } from './Code';
import { Body, Headline } from './parts';
import { can, isGone } from './words';

const MODES: [bit: number, service: string, label: string][] = [
  [1, 'alarm_arm_home', 'Home'], [2, 'alarm_arm_away', 'Away'], [4, 'alarm_arm_night', 'Night'], [32, 'alarm_arm_vacation', 'Holiday'], [16, 'alarm_arm_custom_bypass', 'Custom'],
];

export function AlarmDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const box = useCode();
  const modes = MODES.filter(([bit]) => can(e, bit)).map(([, value, label]) => ({ value, label }));
  const [mode, setMode] = useState<string>();
  const chosen = modes.find((m) => m.value === mode) ?? modes.find((m) => m.label === 'Away') ?? modes[0];
  const on = e.state !== 'disarmed' && e.state !== 'unknown';
  const format = codeKind(e.attributes.code_format);
  const kind = (on ? e.attributes.code_disarm_required : e.attributes.code_arm_required) === false ? null : format;
  const turnOff = () => void act('alarm_control_panel.alarm_disarm', box.take());
  const turnOn = () => { if (chosen) void act(`alarm_control_panel.${chosen.value}`, box.take()); };

  return (
    <Body e={e} problem={problem} more={{ omit: ['changed_by', 'code_arm_required', 'code_disarm_required'] }}>
      <Headline e={e} />
      {!isGone(e) && (
        <>
          {!on && modes.length > 1 && (
            <Segment label="Which way to turn it on" value={chosen?.value} options={modes} onPick={async (v) => { setMode(v); return true; }} />
          )}
          {kind && (on || modes.length > 0) && <CodePad key={on ? 'code-off' : 'code-on'} box={box} kind={kind} onEnter={on ? turnOff : turnOn} />}
          {on
            ? <Slide key="off" name="Turn off the alarm" words="Slide to turn off" again="Tap again to turn off" side="right" hot={e.state === 'triggered' || e.state === 'pending'}
                busy={e.state === 'disarming'} icon={<ShieldCheck size={20} />} onAct={turnOff} />
            : chosen && <Slide key="on" name={`Turn on the alarm, ${chosen.label}`} words="Slide to turn on" again="Tap again to turn on"
                icon={<Shield size={20} />} onAct={turnOn} />}
        </>
      )}
    </Body>
  );
}
