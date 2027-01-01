import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clamp, formatNumber } from '../util';
import { useTarget } from './useAct';

const ARC = 270;
const START = 135; // degrees from the right, so the gap is at the bottom
const VB = 200;
const MID = VB / 2;
const R = 88;
const TICKS = 60;

const tick = (i: number, from = i % 10 ? 84 : 79): string => {
  const a = polar(START + (i / TICKS) * ARC, from);
  const b = polar(START + (i / TICKS) * ARC, 94);
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
};
const marks = (from: number, to: number): string => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => tick(from + i)).join('');
let every = '';

/** The ring by itself, for a machine that is off or aims for nothing. */
export const Ring = () => <svg className="sd-ring" viewBox={`0 0 ${VB} ${VB}`} aria-hidden><path className="sd-dial-track" d={(every ||= marks(0, TICKS))} /></svg>;

/**
 * A thermostat's ring. The bright ticks are the way from the room's temperature to the one asked for.
 * Only the ring takes a drag, so scrolling past the middle changes nothing. The temperature is sent when
 * the finger lifts, or once the buttons rest.
 */
export function TempDial({ value, min, max, step, now, tint, say, foot, name, onOpen, onSet }: {
  value: number;
  min: number;
  max: number;
  step: number;
  /** The room's own temperature: a small mark on the ring. */
  now: number | null;
  tint: 'heat' | 'cool' | 'plain' | 'off';
  /** What it is doing, under the number. */
  say?: string;
  /** Between the two buttons. */
  foot?: ReactNode;
  /** Which thermostat, where a page shows more than one thing. */
  name?: string;
  /** What a tap on the number does. */
  onOpen?: () => void;
  onSet: (v: number) => Promise<boolean>;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const finger = useRef<number | null>(null);
  const { shown, live, set } = useTarget(value, onSet);
  const span = Math.max(0.0001, max - min);
  const part = (v: number) => clamp((v - min) / span, 0, 1);
  const snap = (v: number) => clamp(Number((Math.round(v / step) * step).toFixed(4)), min, max);

  const at = (e: PointerEvent): number => {
    const box = ref.current!.getBoundingClientRect();
    const deg = (Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
    let along = (deg - START + 720) % 360;
    if (along > ARC) along = along - ARC > (360 - ARC) / 2 ? 0 : ARC; // in the gap: the nearer end
    return snap(min + (along / ARC) * span);
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowRight: shown + step, ArrowUp: shown + step, ArrowLeft: shown - step, ArrowDown: shown - step, Home: min, End: max }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    set(snap(to));
  };
  const done = (e: PointerEvent, cancelled?: boolean) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    if (cancelled) live(value); else set(at(e), 0);
  };
  const knob = polar(START + part(shown) * ARC, R);
  const [to, from] = [Math.round(part(shown) * TICKS), now === null ? 0 : Math.round(part(now) * TICKS)];

  return (
    <div className={`sd-dial is-${tint}`}>
      <div className="sd-dial-face">
        <svg
          ref={ref}
          role="slider"
          tabIndex={0}
          aria-label={name ? `${name}, temperature to reach` : 'Temperature to reach'}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={shown}
          aria-valuetext={`${formatNumber(shown)}°`}
          viewBox={`0 0 ${VB} ${VB}`}
          onKeyDown={key}
        >
          <path className="sd-dial-track" d={(every ||= marks(0, TICKS))} />
          {tint !== 'off' && <path className="sd-dial-fill" d={marks(Math.min(to, from), Math.max(to, from))} />}
          {now !== null && now > min && now < max && <path className="sd-dial-now" d={tick(from, 77)} />}
          <circle className="sd-dial-knob" {...point(knob)} r={9} />
          <path
            className="sd-dial-grab"
            d={arc(START, START + ARC)}
            onPointerDown={(e) => {
              if (e.button || finger.current !== null) return;
              finger.current = e.pointerId;
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
              live(at(e));
            }}
            onPointerMove={(e) => { if (finger.current === e.pointerId) live(at(e)); }}
            onPointerUp={(e) => done(e)}
            onPointerCancel={(e) => done(e, true)}
          />
        </svg>
        {onOpen
          ? <button type="button" className="sd-dial-mid" aria-label={`${name}: ${formatNumber(shown)}°${say ? `, ${say}` : ''}`} onClick={onOpen}><b>{formatNumber(shown)}°</b><span>{say}</span></button>
          : <b aria-hidden>{formatNumber(shown)}°</b>}
      </div>
      <div className="sd-dial-buttons">
        <button type="button" className="sh-rb" aria-label={name ? `${name} cooler` : 'Cooler'} disabled={shown <= min} onClick={() => set(snap(shown - step))}><Minus size={18} /></button>
        {foot}
        <button type="button" className="sh-rb" aria-label={name ? `${name} warmer` : 'Warmer'} disabled={shown >= max} onClick={() => set(snap(shown + step))}><Plus size={18} /></button>
      </div>
    </div>
  );
}

const point = (p: { x: number; y: number }) => ({ cx: p.x, cy: p.y });

function polar(deg: number, radius: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: MID + Math.cos(rad) * radius, y: MID + Math.sin(rad) * radius };
}

function arc(from: number, to: number): string {
  const a = polar(from, R);
  const b = polar(to, R);
  return `M${a.x} ${a.y}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}
