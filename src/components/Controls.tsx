import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { clamp, formatNumber } from '../util';
import { usePending, useTarget } from './useAct';

// Small controls shared by sheets, cards and the right-click menu. Each one shows the wish at
// once and goes back by itself when Home Assistant refuses.

export interface Option { value: string; label: string; icon?: ReactNode }

/** A few choices side by side. It wraps when they do not fit on one line. */
export function Segment({ label, value, options, onPick, icons }: {
  label: string;
  value: string | undefined;
  options: Option[];
  onPick: (v: string) => Promise<boolean>;
  /** Draw only the icons; the words become the names. */
  icons?: boolean;
}) {
  const [shown, ask] = usePending(value);
  return (
    <div className="simui-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`simui-segbtn${shown === o.value ? ' is-active' : ''}`}
          aria-pressed={shown === o.value}
          aria-label={icons ? o.label : undefined}
          title={icons ? o.label : undefined}
          onClick={() => { if (shown !== o.value) ask(o.value, onPick(o.value)); }}
        >
          {icons ? o.icon : <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

/** Many choices: the phone's own list, behind one quiet pill. */
export function Choice({ label, value, options, onPick, placeholder = 'Choose' }: {
  label: string;
  value: string | undefined;
  options: Option[];
  onPick: (v: string) => Promise<boolean>;
  placeholder?: string;
}) {
  const [shown, ask] = usePending(value);
  const known = options.some((o) => o.value === shown);
  return (
    <span className="simui-fsel-wrap">
      <select className="simui-fsel" aria-label={label} value={known ? shown : ''} onChange={(e) => ask(e.target.value, onPick(e.target.value))}>
        {!known && <option value="" disabled>{shown || placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="simui-fsel-caret" size={15} strokeWidth={2} aria-hidden />
    </span>
  );
}

const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(4));

/** − 21° + */
export function Stepper({ label, value, min, max, step, unit = '°', less = 'Lower', more = 'Raise', onSet }: {
  label: string; value: number; min: number; max: number; step: number; unit?: string; less?: string; more?: string;
  onSet: (v: number) => Promise<boolean>;
}) {
  const { shown, set } = useTarget(value, onSet);
  const by = (d: number) => set(clamp(round(shown + d, step), min, max));
  return (
    <div className="sh-step" role="group" aria-label={label}>
      <button type="button" aria-label={`${less}: ${label}`} disabled={shown <= min} onClick={() => by(-step)}><Minus size={16} /></button>
      <b aria-live="polite">{formatNumber(shown)}{unit}</b>
      <button type="button" aria-label={`${more}: ${label}`} disabled={shown >= max} onClick={() => by(step)}><Plus size={16} /></button>
    </div>
  );
}

/** After the first press, how long the second one counts. */
const ARMED = 4000;
/** Two presses closer than this are one nervous double tap. */
const TWITCH = 450;
/** After a command, presses are ignored for a moment, so nothing is reversed by mistake. */
const PAUSE = 1200;

/** Two presses for things that must never happen by accident. */
export function useConfirm(run: () => void): { armed: boolean; press: () => void; now: () => void } {
  const [armed, setArmed] = useState(false);
  const at = useRef(0);
  const done = useRef(0);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), ARMED);
    return () => window.clearTimeout(t);
  }, [armed]);
  const now = () => {
    if (Date.now() - done.current < PAUSE) return;
    done.current = Date.now();
    setArmed(false);
    run();
  };
  const press = () => {
    if (Date.now() - done.current < PAUSE) return;
    if (!armed) { at.current = Date.now(); setArmed(true); } else if (Date.now() - at.current > TWITCH) now();
  };
  return { armed, press, now };
}

/** A button that asks once more: "Unlock", then "Tap again". */
export function ConfirmButton({ children, name, className, disabled, onConfirm, again = 'Tap again' }: {
  children: ReactNode;
  /** What it does, for a screen reader: "Unlock Front Door". */
  name: string;
  className: string;
  disabled?: boolean;
  onConfirm: () => void;
  again?: string;
}) {
  const { armed, press } = useConfirm(onConfirm);
  return (
    <button
      type="button"
      className={`${className}${armed ? ' is-armed' : ''}`}
      disabled={disabled}
      aria-label={armed ? `${again}: ${name}` : name}
      onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}
      onClick={press}
    >
      {armed ? again : children}
    </button>
  );
}
