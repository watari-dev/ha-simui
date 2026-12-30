import { useId, useState, type ReactNode } from 'react';
import { iconNode } from '../../components/icons';

/** A quiet label over a control. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="simui-field"><span>{label}</span>{children}</label>;
}

/** The same, for a set of buttons. */
export function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return <div className="simui-field" role="group" aria-labelledby={id}><span id={id}>{label}</span>{children}</div>;
}

export function Text({ value, placeholder, onChange, ...rest }: {
  value: string; placeholder?: string; onChange: (v: string) => void; type?: 'text' | 'url'; 'aria-label'?: string;
}) {
  return <input className="simui-input" enterKeyHint="done" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

/** Keeps what is typed, so "-" and "1." are fine on the way to a number. */
export function Num({ value, label, placeholder, onChange }: { value: number | undefined; label: string; placeholder?: string; onChange: (n: number | undefined) => void }) {
  const [text, setText] = useState(value == null ? '' : String(value));
  return (
    <input
      className="simui-input" inputMode="decimal" enterKeyHint="done" aria-label={label} placeholder={placeholder} value={text}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.');
        setText(t);
        if (t.trim() === '') onChange(undefined);
        else if (Number.isFinite(Number(t))) onChange(Number(t));
      }}
    />
  );
}

export function Pick<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string;
}) {
  return (
    <select className="simui-input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Segments<T extends string | number>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="simui-segs">
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" className="simui-switchrow" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span>{children}</span><i aria-hidden />
    </button>
  );
}

const COLOURS: [string, string][] = [
  ['--warm', 'Yellow'], ['--warn', 'Amber'], ['--down', 'Red'], ['--pink', 'Pink'], ['--violet', 'Violet'], ['--cyan', 'Blue'], ['--teal', 'Teal'], ['--up', 'Green'], ['--slate', 'Grey'],
];

/** Plain dots. The first one lets the chart choose. */
export function Dots({ value, onChange }: { value: string | undefined; onChange: (css: string | undefined) => void }) {
  const now = value?.match(/--[\w-]+/)?.[0]; // older charts saved `var(--warm, #ffb267)`
  return (
    <div className="simui-dots">
      <button type="button" className="is-auto" aria-label="Automatic colour" title="Automatic" aria-pressed={!value} onClick={() => onChange(undefined)}><i /></button>
      {COLOURS.map(([v, name]) => (
        <button key={v} type="button" aria-label={name} title={name} aria-pressed={now === v} onClick={() => onChange(`var(${v})`)}><i style={{ background: `var(${v})` }} /></button>
      ))}
    </div>
  );
}

const ICONS: [string, string][] = [
  ['lightbulb', 'Light'], ['thermometer', 'Temperature'], ['zap', 'Power'], ['activity', 'Activity'], ['gauge', 'Dial'], ['shield', 'Safety'], ['lock', 'Lock'],
  ['blinds', 'Blinds'], ['fan', 'Fan'], ['tv', 'TV'], ['cast', 'Music'], ['server', 'Computer'], ['sparkles', 'Scene'], ['home', 'Home'], ['power', 'On and off'], ['box', 'Box'],
];

/** Only icons the cards can really draw (`components/icons`). */
export function Icons({ value, none, onChange }: { value: string | undefined; none: string; onChange: (icon: string | undefined) => void }) {
  return (
    <div className="simui-icons">
      <button type="button" className="is-none" aria-pressed={!value} onClick={() => onChange(undefined)}>{none}</button>
      {ICONS.map(([id, name]) => (
        <button key={id} type="button" aria-label={name} title={name} aria-pressed={value === id} onClick={() => onChange(id)}>{iconNode(id, 18)}</button>
      ))}
    </div>
  );
}
