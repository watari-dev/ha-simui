import { useEffect, useMemo, useRef, useState } from 'react';
import type { HassEntity } from '../types';
import { clamp, formatNumber } from '../util';
import { useLineCall } from './useLine';

/** Whether this thermostat keeps between two temperatures instead of aiming for one. */
export function rangeOf(e: HassEntity): [number, number] | null {
  const low = Number(e.attributes.target_temp_low ?? NaN);
  const high = Number(e.attributes.target_temp_high ?? NaN);
  return e.attributes.temperature == null && Number.isFinite(low) && Number.isFinite(high) ? [low, high] : null;
}

/** − 21° + for one thermostat. Quick taps are one command: the last number wins. */
export function TargetStepper({ e, name }: { e: HassEntity; name: string }) {
  const call = useLineCall(useMemo(() => [e.entity_id], [e.entity_id]));
  const a = e.attributes;
  const range = rangeOf(e);
  const wide = range ? range[1] - range[0] : 0;
  const base = range ? range[0] : Number(a.temperature);
  const min = Number(a.min_temp ?? 7);
  const max = Number(a.max_temp ?? 35) - wide; // both ends move together
  const step = Number(a.target_temp_step) || (Number(a.max_temp) > 50 ? 1 : 0.5); // Fahrenheit homes move by whole degrees
  const [want, setWant] = useState<number | null>(null);
  const timer = useRef<number>(undefined);
  const waiting = useRef<(() => Promise<boolean>) | null>(null);
  /** It appears where a switch was a moment ago. The second tap of a double tap must not land on it. */
  const [born] = useState(() => Date.now());
  useEffect(() => { setWant(null); }, [base]);

  const send = () => {
    const go = waiting.current;
    waiting.current = null;
    window.clearTimeout(timer.current);
    if (!go) return;
    // The number on screen is a wish until Home Assistant says so. Give up on it after a while.
    void go().then((ok) => {
      if (!ok) setWant(null);
      else if (!waiting.current) timer.current = window.setTimeout(() => setWant(null), 8000);
    });
  };
  const leaving = useRef(send);
  leaving.current = send;
  useEffect(() => () => leaving.current(), []); // leaving the page must not lose the last tap

  const nudge = (d: number) => {
    if (Date.now() - born < 450) return;
    const next = clamp(Math.round(((want ?? base) + d) * 100) / 100, min, Math.max(min, max));
    setWant(next);
    waiting.current = () => call('climate', 'set_temperature', range ? { target_temp_low: next, target_temp_high: next + wide } : { temperature: next });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(send, 600);
  };
  const v = want ?? base;
  return (
    <div className="sh-step">
      <button type="button" aria-label={`${name} cooler`} disabled={v <= min} onClick={() => nudge(-step)}>−</button>
      <b className={range ? 'is-range' : ''} aria-live="polite">{range ? `${formatNumber(v)}–${formatNumber(v + wide)}°` : `${formatNumber(v)}°`}</b>
      <button type="button" aria-label={`${name} warmer`} disabled={v >= max} onClick={() => nudge(step)}>+</button>
    </div>
  );
}
