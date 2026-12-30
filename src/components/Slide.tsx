import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { clamp } from '../util';
import { useConfirm } from './Controls';

/** The thumb and its two 4px margins. */
const THUMB = 72;
/** How far the thumb must travel before letting go does anything. */
const FAR = 0.85;

/**
 * A full-width bolt. Sliding it all the way acts; a short slide, a scroll or a second finger
 * does not. Without a slide (keyboard, screen reader, one-handed) it takes two presses.
 */
export function Slide({ name, words, again, icon, side = 'left', hot, busy, tap, onAct }: {
  /** For a screen reader: "Unlock Front Door". */
  name: string;
  words: string;
  /** What it says after the first press. */
  again: string;
  icon: ReactNode;
  /** Where the thumb rests. It slides to the other side. */
  side?: 'left' | 'right';
  hot?: boolean;
  busy?: boolean;
  /** One press is enough: locking and closing. */
  tap?: boolean;
  onAct: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const from = useRef<{ x: number; id: number } | null>(null);
  /** This touch was a slide or a second finger: the click after it means nothing. */
  const spent = useRef(false);
  const [by, setBy] = useState<number | null>(null);
  const [nudge, setNudge] = useState(false);
  const { armed, press, now } = useConfirm(onAct);
  const way = side === 'left' ? 1 : -1;
  const travel = () => Math.max(1, (ref.current?.clientWidth ?? 300) - THUMB);

  const stop = () => { from.current = null; setBy(null); };
  const shake = () => { setNudge(true); window.setTimeout(() => setNudge(false), 420); };

  return (
    <button
      ref={ref}
      type="button"
      className={['sd-slide', `is-${side}`, hot && 'is-hot', by !== null && 'is-drag', nudge && 'is-nudge', armed && 'is-armed'].filter(Boolean).join(' ')}
      aria-label={armed ? `${again}: ${name}` : name}
      aria-disabled={busy || undefined}
      style={by === null ? undefined : { '--by': `${by * way}px` } as CSSProperties}
      onPointerDown={(e) => {
        if (from.current) { spent.current = true; stop(); return; }
        spent.current = false;
        if (e.button || busy || !e.isPrimary) return;
        from.current = { x: e.clientX, id: e.pointerId };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      }}
      onPointerMove={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const d = (e.clientX - from.current.x) * way;
        if (by === null && Math.abs(d) < 5) return;
        spent.current = true;
        setBy(clamp(d, 0, travel()));
      }}
      onPointerUp={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const d = by;
        stop();
        if (d === null) return;
        if (d >= travel() * FAR) now(); else shake();
      }}
      onPointerCancel={() => { spent.current = true; stop(); }}
      onKeyDown={(e) => { spent.current = false; if (e.repeat) e.preventDefault(); }}
      onClick={() => {
        if (spent.current) { spent.current = false; return; }
        if (busy) return;
        if (tap) { now(); return; }
        if (!armed) shake();
        press();
      }}
    >
      <span aria-live="polite">{armed ? again : words}</span>
      <i aria-hidden>{icon}</i>
    </button>
  );
}
