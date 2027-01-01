import { useEffect, useRef, useState } from 'react';
import type { HassEntity } from '../../types';
import { domainOf, friendly, heldFor, prettyState } from '../../util';
import { Choice, ConfirmButton, Segment, Stepper } from '../../components/Controls';
import { useAct } from '../../components/useAct';
import { useHassSource } from '../../hass/context';
import { useGuarded } from '../rows/useGuarded';
import { Body, Headline, Line, Slider } from './parts';
import { isGone, reading, stateWords, withUnit } from './words';

/** A list to choose from. */
export function SelectDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const domain = domainOf(e.entity_id);
  const options = (Array.isArray(e.attributes.options) ? (e.attributes.options as string[]) : []).map((v) => ({ value: v, label: prettyState(v) }));
  const pick = (v: string) => act(`${domain}.select_option`, { option: v });
  const few = options.length <= 6 && options.every((o) => o.label.length <= 16);
  return (
    <Body e={e} problem={problem} more={{ omit: ['options'], noHistory: true }}>
      <Headline e={e} />
      {!isGone(e) && options.length > 0 && (few
        ? <Segment label="Choose" value={e.state} options={options} onPick={pick} />
        : <Line name="Change to"><Choice label="Change to" value={e.state} options={options} onPick={pick} /></Line>)}
    </Body>
  );
}

export function NumberDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const [live, setLive] = useState<number | null>(null);
  const a = e.attributes;
  const unit = String(a.unit_of_measurement ?? '');
  const value = Number(e.state);
  const known = Number.isFinite(value) && e.state !== '';
  const min = Number(a.min ?? 0);
  const max = Number(a.max ?? 100);
  const step = Number(a.step) || 1;
  const say = (v: number) => withUnit(reading(v), unit);
  const set = (v: number) => act(`${domainOf(e.entity_id)}.set_value`, { value: v });
  return (
    <Body e={e} problem={problem} more={{ omit: ['min', 'max', 'step', 'mode', 'initial', 'unit_of_measurement'], noHistory: true }}>
      <Headline e={e} words={known ? say(live ?? value) : undefined} sub={known ? `From ${say(min)} to ${say(max)}` : undefined} />
      {!isGone(e) && (
        <>
          {a.mode !== 'box' && known && <Slider label="Value" value={value} min={min} max={max} step={step} text={say} atEnd onLive={setLive} onSet={set} />}
          <Line name={a.mode === 'box' || !known ? 'Value' : 'Exactly'}>
            <Stepper label="Value" value={known ? value : min} min={min} max={max} step={step} unit={unit.startsWith('°') || unit === '%' ? unit : ''} onSet={set} />
          </Line>
        </>
      )}
    </Body>
  );
}

/** Text to change. A helper marked as a password never shows what it holds. */
export function TextDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const secret = e.attributes.mode === 'password';
  const box = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const min = Number(e.attributes.min ?? 0);
  // Take over a change made elsewhere, but never while someone is typing.
  useEffect(() => {
    const el = box.current;
    if (el && !secret && (el.getRootNode() as Document | ShadowRoot).activeElement !== el) el.value = e.state === 'unknown' ? '' : e.state;
  }, [e.state, secret]);
  // A secret does not outlive the sheet.
  useEffect(() => { const el = box.current; return () => { if (el) el.value = ''; }; }, []);

  const save = async () => {
    const el = box.current;
    // An empty box never wipes a password: nobody can see what is lost.
    if (!el || busy || el.value.length < min || (secret && !el.value)) return;
    const value = el.value;
    if (secret) el.value = '';
    setBusy(true);
    await act(`${domainOf(e.entity_id)}.set_value`, { value });
    setBusy(false);
  };
  const held = secret ? 'Hidden' : e.state === '' ? 'Empty' : e.state === 'unknown' || isGone(e) ? stateWords(e) : e.state;
  return (
    <Body e={e} problem={problem} more={{ omit: ['min', 'max', 'pattern', 'mode'], noHistory: true, noChanges: true }}>
      <Headline e={e} words={held} sub={null} />
      {!isGone(e) && (
        <form className="sd-textline" onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
          <input
            ref={box}
            className={`sd-text${secret ? ' is-secret' : ''}`}
            type="text"
            aria-label="New text"
            placeholder={secret ? 'New password' : 'Type here'}
            maxLength={Number(e.attributes.max) || 255}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <button type="submit" className="sh-pill is-strong" disabled={busy}>Save</button>
        </form>
      )}
    </Body>
  );
}

/** Scenes, scripts and buttons: one thing to press. */
export function RunDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 2500);
    return () => window.clearTimeout(t);
  }, [done]);
  const domain = domainOf(e.entity_id);
  const running = domain === 'script' && e.state === 'on';
  // A scene's or button's state is the time it was last used.
  const last = domain === 'script' || domain === 'automation' ? String(e.attributes.last_triggered ?? '') : e.state;
  const ago = heldFor('', last).replace(' for ', '');
  const used = Number.isFinite(Date.parse(last)) ? (ago ? `Last used ${ago} ago` : 'Used just now') : 'Not used yet';
  const guarded = useGuarded(e.entity_id);
  const asks = useHassSource().asks?.(e.entity_id) ?? false;
  const go = domain === 'scene' ? 'Use this scene' : /button/.test(domain) ? 'Press' : 'Run';
  const words = isGone(e) ? undefined : running ? 'Running' : done ? 'Done' : 'Ready';
  const run = async () => {
    const service = domain === 'button' || domain === 'input_button' ? 'press' : domain === 'automation' ? 'trigger' : 'turn_on';
    if (await act(`${domain}.${service}`)) setDone(true);
  };
  return (
    <Body e={e} problem={problem} more={{ omit: ['last_triggered', 'mode', 'current', 'id'], noHistory: true }}>
      <Headline e={e} words={words} sub={isGone(e) ? undefined : asks ? 'It has to be told something first, so an automation runs it' : used} />
      {!isGone(e) && (running || !asks) && (
        <div className="sd-buttons">
          {running
            ? <button type="button" className="sh-pill is-strong is-big" onClick={() => void act('script.turn_off')}>Stop</button>
            : guarded ? <ConfirmButton className="sh-pill is-strong is-big" name={`${go} ${friendly(e)}`} onConfirm={() => void run()}>{go}</ConfirmButton>
              : <button type="button" className="sh-pill is-strong is-big" onClick={() => void run()}>{go}</button>}
        </div>
      )}
    </Body>
  );
}
