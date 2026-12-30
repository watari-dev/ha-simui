import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { clamp } from '../util';

interface BoltProps {
  label: string;
  /** Locked, or shut. */
  safe: boolean;
  busy?: boolean;
  /** What a tap does while it is open, and what a slide does while it is safe. */
  words: { close: string; open: string };
  icon: ReactNode;
  onClose: () => void;
  onOpen: () => void;
}

/** How far the bolt must travel before letting go opens anything. */
const FAR = 0.8;
/** After a command, taps are ignored for a moment: a double tap must not reverse a door. */
const PAUSE = 1200;

/**
 * A door bolt. One tap makes things safe (lock, close). Opening needs a full slide, so a
 * stray touch, a scroll or a second finger can never open the house. From the keyboard or a
 * screen reader, opening takes two presses.
 */
export function Bolt({ label, safe, busy, words, icon, onClose, onOpen }: BoltProps) {
  const ref = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; id: number } | null>(null);
  const last = useRef(0);
  const [by, setBy] = useState<number | null>(null);
  const [nudge, setNudge] = useState(false);
  const [armed, setArmed] = useState(false);
  const travel = () => (ref.current?.clientWidth ?? 128) - 58;

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);
  useEffect(() => { setArmed(false); }, [safe]);

  const run = (f: () => void) => {
    if (busy || Date.now() - last.current < PAUSE) return;
    last.current = Date.now();
    f();
  };
  const cancel = () => { from.current = null; setBy(null); };
  const end = () => {
    if (!from.current) return;
    const d = by ?? 0;
    cancel();
    if (!safe && (Math.abs(d) < 4 || d > travel() * 0.4)) run(onClose);
    else if (safe && d < -travel() * FAR) run(onOpen);
    else if (safe) { setNudge(true); window.setTimeout(() => setNudge(false), 420); }
  };
  /** Keyboard and screen readers, which cannot slide. */
  const press = () => {
    if (!safe) run(onClose);
    else if (!armed) setArmed(true);
    else { setArmed(false); run(onOpen); }
  };

  const left = by === null ? undefined : 4 + clamp((safe ? travel() : 0) + by, 0, travel());
  return (
    <div
      ref={ref}
      className={`sh-bolt${safe ? ' is-locked' : ''}${by !== null ? ' is-drag' : ''}${nudge ? ' is-nudge' : ''}${armed ? ' is-armed' : ''}`}
      role="switch"
      tabIndex={0}
      aria-checked={safe}
      aria-label={armed ? `${label}: press again to ${words.open.toLowerCase()}` : label}
      aria-busy={busy}
      onPointerDown={(e) => {
        if (from.current) { cancel(); return; } // a second finger: not a slide
        if (e.button || !e.isPrimary) return;
        from.current = { x: e.clientX, id: e.pointerId };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      }}
      onPointerMove={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const d = e.clientX - from.current.x;
        if (by !== null || Math.abs(d) > 3) setBy(d);
      }}
      onPointerUp={(e) => { if (from.current?.id === e.pointerId) end(); }}
      onPointerCancel={cancel}
      onClick={(e) => { if (e.detail === 0) press(); }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (!e.repeat) press();
      }}
    >
      <span aria-hidden>{armed ? 'Again' : safe ? words.open : words.close}</span>
      <i style={left === undefined ? undefined : { left }}>{icon}</i>
    </div>
  );
}

export function LockBolt({ name, locked, busy, onLock, onUnlock }: {
  name: string; locked: boolean; busy: boolean; onLock: () => void; onUnlock: () => void;
}) {
  const Icon = locked ? Lock : LockOpen;
  return (
    <Bolt
      label={/lock$/i.test(name) ? name : `${name} lock`}
      safe={locked}
      busy={busy}
      words={{ close: 'Lock', open: 'Unlock' }}
      icon={<Icon size={16} strokeWidth={2.2} />}
      onClose={onLock}
      onOpen={onUnlock}
    />
  );
}
