import { useContext, type CSSProperties, type ReactNode } from 'react';
import type { Line } from './model';
import { PlaceContext, useHomeActions } from './homeContext';
import { useHold } from './useLine';

/** Every device reads the same way: picture, name and state, control. */
export function Row({ line, lead, name, state, control, below, className = '', style, onOpen }: {
  line: Line;
  lead: ReactNode;
  /** A song title. Unlike the device's own name it stays on one line, so the card keeps its height. */
  name?: string;
  state: ReactNode;
  control?: ReactNode;
  below?: ReactNode;
  className?: string;
  style?: CSSProperties;
  onOpen?: () => void;
}) {
  const { open, menu } = useHomeActions();
  const place = useContext(PlaceContext);
  const hold = useHold((x, y) => menu(x, y, line));
  return (
    <div className={`sh-row ${className}`} style={style} {...hold.handlers}>
      {lead}
      <button
        type="button"
        className="sh-tt"
        onClick={onOpen ?? (() => open(line))}
      >
        <b className={name ? undefined : 'is-name'}>{name ?? line.name}</b>
        <span>{place && <>{place} · </>}{state}</span>
      </button>
      {control}
      {below}
    </div>
  );
}

export function Toggle({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return <button type="button" className="sh-tog" role="switch" aria-checked={on} aria-label={label} onClick={onToggle} />;
}

export function Disc({ on, pressed = on, label, onToggle, children }: { on: boolean; /** Switched on, though it may be waiting. */ pressed?: boolean; label: string; onToggle?: () => void; children: ReactNode }) {
  if (!onToggle) return <span className={`sh-disc${on ? ' is-on' : ''}`} aria-hidden>{children}</span>;
  return (
    <button type="button" className={`sh-disc${on ? ' is-on' : ''}`} aria-pressed={pressed} aria-label={label} onClick={onToggle}>
      {children}
    </button>
  );
}
