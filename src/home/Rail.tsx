import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { clamp } from '../util';

interface Props {
  /** 0–100, as Home Assistant last reported it. */
  value: number;
  label: string;
  /** What a screen reader hears, e.g. "71%". */
  text: (v: number) => string;
  /** Called while dragging (at most four times a second, and never while one is still on its way) and once at the end. */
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
/** How long the slider trusts the finger once the command was taken, before it believes Home Assistant again. */
const SETTLE = 2500;
/** The same, while there is no answer yet: a slow lamp must not make the slider jump back. */
const PATIENCE = 8000;
/** How long the last command waits for the one before it. */
const TURN = 4000;

/** What moves is moved by the graphics card: nothing is measured or painted again. */
export function Track({ p }: { p: number }) {
  return (
    <>
      <span className="sh-fill"><b style={{ transform: `translateX(${(p - 1) * 100}%)` }} /></span>
      <span className="sh-knob" style={{ '--p': p, transform: `translateX(${p * 100}%)` } as CSSProperties}><i /></span>
    </>
  );
}

/** The one slider on Home: a thin track and a round thumb filled with the lamp's own colour. */
export function Rail({ value, label, text, onSet, onLive, atEnd, hue, step = 5 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [mine, setMine] = useState<number | null>(null);
  const drag = useRef<{ x: number; id: number; moved: boolean; left: number; width: number } | null>(null);
  const sent = useRef(0);
  const busy = useRef<Promise<unknown> | null>(null);
  const settle = useRef<number>(undefined);
  const asked = useRef(0);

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
    // Measured once, when the finger lands: measuring at every move makes the browser lay out the page each time.
    const r = drag.current ?? ref.current!.getBoundingClientRect();
    return Math.round(clamp((clientX - r.left) / r.width, 0, 1) * 100);
  };
  const trust = (ms: number) => {
    if (drag.current || !ref.current) return;
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => show(null), ms);
  };
  const finish = (v: number) => {
    show(v);
    const mark = (asked.current += 1);
    trust(PATIENCE);
    // Some lamps ignore what they are told while they are still busy, and this is the one that counts.
    const turn = busy.current && Promise.race([busy.current, new Promise((r) => window.setTimeout(r, TURN))]);
    const send = async () => {
      if (mark !== asked.current) return undefined; // a newer one is waiting
      trust(PATIENCE);
      return onSet(v);
    };
    void (turn ? turn.then(send) : send()).then((ok) => {
      if (mark !== asked.current || drag.current || !ref.current) return;
      if (ok === false) { window.clearTimeout(settle.current); show(null); } else trust(SETTLE);
    });
  };
  /** One command at a time: a lamp that answers slowly gets fewer of them, not a queue. */
  const along = (v: number) => {
    if (busy.current || Date.now() - sent.current <= SEND_EVERY) return;
    sent.current = Date.now();
    const mine = Promise.resolve(onSet(v)).then(done, done);
    busy.current = mine;
    function done() { if (busy.current === mine) busy.current = null; }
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
      onPointerDown={(e) => {
        if (e.button || drag.current) return;
        window.clearTimeout(settle.current);
        const { left, width } = e.currentTarget.getBoundingClientRect();
        drag.current = { x: e.clientX, id: e.pointerId, moved: false, left, width };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
        d.moved = true;
        const next = at(e.clientX);
        show(next);
        if (!atEnd) along(next);
      }}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        const last = at(e.clientX);
        drag.current = null;
        finish(last);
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
      <Track p={v / 100} />
    </div>
  );
}
