import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { clamp, formatNumber, prettyState } from '../../util';

const HOLD_ON = 350;

/**
 * A button for things that move or stop something real. The first tap asks, the second
 * one, a moment later, does it. A double tap or a held key counts as the first tap only.
 */
export function SureButton({ label, name, onSure }: { label: string; name: string; onSure: () => void }) {
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!asked) return;
    const t = window.setTimeout(() => setAsked(0), 4000);
    return () => window.clearTimeout(t);
  }, [asked]);
  useEffect(() => setAsked(0), [label]);
  return (
    <button
      type="button"
      className={`sh-pill simui-sure${asked ? ' is-strong' : ''}`}
      aria-label={asked ? `Tap again to ${label.toLowerCase()} ${name}` : `${label} ${name}`}
      onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}
      onBlur={() => setAsked(0)}
      onClick={() => {
        if (!asked) setAsked(Date.now());
        else if (Date.now() - asked > HOLD_ON) { setAsked(0); onSure(); }
      }}
    >
      <span aria-live="polite">{asked ? 'Tap again' : label}</span>
    </button>
  );
}

/** Minus, number, plus. Quick taps are one command: the last number wins. */
export function Stepper({ name, value, step, min, max, unit = '', onSet }: {
  name: string; value: number; step: number; min: number; max: number; unit?: string; onSet: (v: number) => void;
}) {
  const [want, setWant] = useState<number | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => { setWant(null); }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const v = want ?? value;
  const nudge = (d: number) => {
    const next = clamp(Number((Math.round((v + d) / step) * step).toFixed(4)), min, max);
    setWant(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onSet(next), 600);
  };
  return (
    <div className="sh-step">
      <button type="button" aria-label={`${name} down`} onClick={() => nudge(-step)}>−</button>
      <b>{formatNumber(v)}{unit}</b>
      <button type="button" aria-label={`${name} up`} onClick={() => nudge(step)}>+</button>
    </div>
  );
}

/** The browser's own list, dressed as a pill. */
export function Pick({ name, value, options, onPick }: { name: string; value: string; options: string[]; onPick: (v: string) => void }) {
  return (
    <span className="simui-pick">
      <select aria-label={name} value={value} onChange={(e) => onPick(e.target.value)}>
        {!options.includes(value) && <option value={value}>{prettyState(value)}</option>}
        {options.map((o) => <option key={o} value={o}>{prettyState(o)}</option>)}
      </select>
      <ChevronDown size={14} aria-hidden />
    </span>
  );
}
