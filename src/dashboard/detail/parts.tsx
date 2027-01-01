import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';
import type { HassEntity } from '../../types';
import { clamp, heldFor } from '../../util';
import { Choice, Segment, type Option } from '../../components/Controls';
import { usePending } from '../../components/useAct';
import { Rail } from '../../home/Rail';
import { Toggle } from '../../home/Row';
import '../../home/home.css';
import { heldBy, isGone, isHot, stateWords } from './words';
import { MoreDetails, type MoreProps } from './MoreDetails';

// Every sheet has the same order: what it is doing, the main control, the rest, then one
// closed line with the details.

/** What stands between the controls and the details: the devices of a group. */
export const Below = createContext<ReactNode>(null);

export function Body({ e, more, problem, children }: {
  e: HassEntity;
  more?: Omit<MoreProps, 'e'>;
  problem?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="sh sd">
      {children}
      <p className="sd-problem" role="alert">{problem}</p>
      {useContext(Below)}
      <MoreDetails e={e} {...more} />
    </div>
  );
}

/** The state in plain words, a quiet line under it, and at most one switch. */
export function Headline({ e, words, sub, hot, control }: {
  e: HassEntity;
  words?: ReactNode;
  /** `undefined` says how long it has been so; `null` says nothing. */
  sub?: ReactNode;
  hot?: boolean;
  control?: ReactNode;
}) {
  const plain = stateWords(e);
  const held = !words || words === plain ? heldBy(e) : heldFor(plain, e.last_changed);
  return (
    <div className="sd-head">
      <div>
        <p className={`sd-say${hot ?? isHot(e) ? ' is-hot' : ''}`}>{words ?? plain}</p>
        {sub === undefined ? held && held !== plain && <p className="sd-sub">{held}</p> : sub && <p className="sd-sub">{sub}</p>}
      </div>
      {!isGone(e) && control}
    </div>
  );
}

/** A switch that moves at once and comes back when the command fails. */
export function Switch({ on, label, onSet }: { on: boolean; label: string; onSet: (on: boolean) => Promise<boolean> }) {
  const [shown, ask] = usePending(on);
  return <Toggle on={shown} label={label} onToggle={() => ask(!shown, onSet(!shown))} />;
}

/** One line: a name at the left, a control at the right. */
export function Line({ name, sub, off, children }: { name: ReactNode; sub?: ReactNode; off?: boolean; children: ReactNode }) {
  return <div className={`sd-line${off ? ' is-off' : ''}`} inert={off}><span>{name}{sub && <small>{sub}</small>}</span>{children}</div>;
}

/** A name, the number, and a slider under them. */
export function Slider({ name, label, value, min = 0, max = 100, step = 1, text, look, lamp, atEnd, lead, off, onSet, onLive }: {
  /** Leave out for the main slider: the headline already shows its number. */
  name?: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  text: (v: number) => string;
  look?: 'warmth' | 'hue' | 'strength';
  /** The thumb's colour. */
  lamp?: string;
  atEnd?: boolean;
  lead?: ReactNode;
  /** In its place, but it does nothing now: the colour of a lamp that is off. */
  off?: boolean;
  onSet: (v: number) => void | Promise<boolean>;
  onLive?: (v: number | null) => void;
}) {
  const [live, setLive] = useState<number | null>(null);
  const range = max - min || 1;
  const real = (p: number) => clamp(Number((Math.round((min + (p / 100) * range) / step) * step).toFixed(4)), min, max);
  const say = (p: number) => text(real(p));
  const pct = clamp(((value - min) / range) * 100, 0, 100);
  return (
    <div className={`sd-field${look ? ` is-${look}` : ''}${off ? ' is-off' : ''}`} inert={off} style={lamp ? { '--lamp': lamp } as CSSProperties : undefined}>
      {name && <div className="sd-label"><span>{name}</span><b>{text(live ?? value)}</b></div>}
      <div className="sd-railbox">
        {lead}
        <Rail
          value={pct}
          label={label}
          text={say}
          atEnd={atEnd}
          hue={look === 'hue'}
          onLive={(p) => { const v = p === null ? null : real(p); setLive(v); onLive?.(v); }}
          onSet={(p) => onSet(real(p))}
        />
      </div>
    </div>
  );
}

/** A named list of choices: side by side when short, else behind one pill. */
export function Pick({ name, value, options, onPick, wide }: {
  name: string;
  value: string | undefined;
  options: Option[];
  onPick: (v: string) => Promise<boolean>;
  /** The main control of this sheet: side by side where it can be, and without its name. */
  wide?: boolean;
}) {
  if (!options.length) return null;
  const letters = options.reduce((n, o) => n + o.label.length, 0);
  if (wide ? letters <= 30 : options.length <= 4 && letters <= 26) {
    return <div className="sd-field">{!wide && <div className="sd-label"><span>{name}</span></div>}<Segment label={name} value={value} options={options} onPick={onPick} /></div>;
  }
  return <Line name={name}><Choice label={name} value={value} options={options} onPick={onPick} /></Line>;
}

export const optionsOf = (list: unknown, words: (v: string) => string): Option[] =>
  Array.isArray(list) ? list.map((v) => ({ value: String(v), label: words(String(v)) })) : [];
