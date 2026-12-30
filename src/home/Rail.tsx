import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { clamp } from '../util';

interface Props {
  /** 0–100, as Home Assistant last reported it. */
  value: number;
  label: string;
  /** What a screen reader hears, e.g. "71%". */
  text: (v: number) => string;
  /** Called while dragging (at most four times a second) and once at the end. */
  onSet: (v: number) => void | Promise<boolean>;
  /** What an arrow key moves by: a three-speed fan ignores less than a third. */
  step?: number;
  /** Lets the row show the number under the finger. `null` when it follows Home Assistant again. */
  onLive?: (v: number | null) => void;
  /** Send only when the finger lifts: for things with a motor. */
  atEnd?: boolean;
  /** `hue` draws the colour strip. */
  hue?: boolean;
}

const SEND_EVERY = 250;
/** How long the slider trusts the finger before it believes Home Assistant again. */
const SETTLE = 2500;

/** The one slider on Home: a thin track and a round thumb filled with the lamp's own colour. */
export function Rail({ value, label, text, onSet, onLive, atEnd, hue, step = 5 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [mine, setMine] = useState<number | null>(null);
  const drag = useRef<{ x: number; id: number; moved: boolean } | null>(null);
  const sent = useRef(0);
  const settle = useRef<number>(undefined);

  const show = (v: number | null) => { setMine(v); onLive?.(v); };

  // Home Assistant caught up, or gave up: follow it again.
  useEffect(() => {
    if (mine !== null && !drag.current && Math.abs(value - mine) < 1.5) {
      window.clearTimeout(settle.current);
      show(null);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(settle.current), []);

  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.round(clamp((clientX - r.left) / r.width, 0, 1) * 100);
  };
  const finish = (v: number) => {
    show(v);
    void Promise.resolve(onSet(v)).then((ok) => { if (ok === false && !drag.current) show(null); });
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => show(null), SETTLE);
  };

  const v = mine ?? value;
  return (
    <div
      ref={ref}
      className={`sh-rail${hue ? ' is-hue' : ''}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      aria-valuetext={text(v)}
      style={{ '--p': v / 100 } as CSSProperties}
      onPointerDown={(e) => {
        if (e.button || drag.current) return;
        window.clearTimeout(settle.current);
        drag.current = { x: e.clientX, id: e.pointerId, moved: false };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
        d.moved = true;
        const next = at(e.clientX);
        show(next);
        if (!atEnd && Date.now() - sent.current > SEND_EVERY) { sent.current = Date.now(); onSet(next); }
      }}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        finish(at(e.clientX));
      }}
      onPointerCancel={() => { drag.current = null; show(null); }}
      onKeyDown={(e) => {
        const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: Math.max(20, step), PageDown: -Math.max(20, step) }[e.key];
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : by ? clamp(v + by, 0, 100) : null;
        if (to === null) return;
        e.preventDefault();
        finish(to);
      }}
    >
      <i />
    </div>
  );
}
