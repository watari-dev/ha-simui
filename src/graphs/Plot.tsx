import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

/** What the pointer reads at one stop. */
export interface Said { head: string; lines: { color?: string; value: string; name: string }[] }

/** How long a reading stays after a finger lets go. */
const LINGER = 4000;

/**
 * A graph that can be read: pointing at it, touching it or the arrow keys pick a stop, and one
 * small card says everything about that moment. It draws at its real width, so text keeps its size.
 */
export function Plot({ height, label, count, place, still, moving, say }: {
  height: number;
  /** What it shows, for people who do not see it. */
  label: string;
  /** Stops from left to right. */
  count: number;
  place: (width: number) => { x: (i: number) => number; near: (px: number) => number };
  /** Drawn once per width and data. */
  still?: (width: number) => ReactNode;
  /** Drawn again for each stop. */
  moving: (width: number, at: number | null) => ReactNode;
  say: (i: number) => Said | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setAt] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => { ro.disconnect(); window.clearTimeout(timer.current); };
  }, []);

  const at = picked === null || !count ? null : Math.min(picked, count - 1);
  const spot = useMemo(() => place(width), [place, width]);
  const drawn = useMemo(() => (width ? still?.(width) : null), [still, width]);
  const set = (i: number | null) => { window.clearTimeout(timer.current); setAt(i === null ? null : Math.max(0, Math.min(count - 1, i))); };
  const point = (e: PointerEvent<HTMLDivElement>) => { if (count) set(spot.near(e.clientX - e.currentTarget.getBoundingClientRect().left)); };
  const away = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return set(null);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAt(null), LINGER);
  };
  const key = (e: KeyboardEvent) => {
    const from = at ?? count - 1;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: count - 1 }[e.key];
    if (to !== undefined && count) { e.preventDefault(); set(to); } else if (e.key === 'Escape' && at !== null) { e.stopPropagation(); set(null); }
  };

  const said = at === null ? null : say(at);
  const words = (s: Said | null) => (s ? [s.head, ...s.lines.map((l) => `${l.name} ${l.value}`)].join(', ') : '');
  const x = at === null ? 0 : spot.x(at);
  return (
    <div
      ref={ref} className="sg-plot" style={{ height }} tabIndex={count ? 0 : -1} role="slider" aria-label={label}
      aria-valuemin={0} aria-valuemax={Math.max(0, count - 1)} aria-valuenow={at ?? Math.max(0, count - 1)} aria-valuetext={words(said ?? (count ? say(count - 1) : null))}
      onPointerDown={point} onPointerMove={point} onPointerLeave={away} onPointerCancel={away} onKeyDown={key} onBlur={() => set(null)}
    >
      {width > 0 && <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">{drawn}{moving(width, at)}</svg>}
      {said && (
        <div className="sg-tip" style={x > width / 2 ? { right: width - x + 12 } : { left: x + 12 }} aria-hidden="true">
          <span>{said.head}</span>
          {said.lines.map((l) => <span key={l.name}>{l.color && <i style={{ background: l.color }} />}<b>{l.value}</b> {l.name}</span>)}
        </div>
      )}
    </div>
  );
}

/** Nothing for a short wait: most answers are there before anybody could read it. */
export const Waiting = ({ ready, height, children = 'No history yet.' }: { ready: boolean; height: number; children?: ReactNode }) => (
  <p className={`sg-wait${ready ? '' : ' is-slow'}`} style={{ height }}>{ready ? children : 'Loading history…'}</p>
);

/** A few choices of time, at the top right of a graph. */
export function Ranges<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="simui-range-toggle" role="group" aria-label="Time shown">
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} className={`simui-range-btn${value === id ? ' active' : ''}`} onClick={() => onPick(id)}>{name}</button>
      ))}
    </div>
  );
}
