import { useCallback, useEffect, useRef, useState } from 'react';
import { useCallService } from '../hass/context';

/** `service` is "light.turn_on". Resolves to false when Home Assistant refused. */
export type Act = (service: string, data?: Record<string, unknown>) => Promise<boolean>;

/**
 * What went wrong, in plain words. Home Assistant's own text is never shown: it is written
 * for developers, and for a lock it can repeat the code that was typed.
 */
export function plainError(err: unknown): string {
  const e = err as { code?: unknown; message?: unknown } | undefined;
  const text = String(e?.message ?? err ?? '');
  if (/requires? a code|none was given|code (is )?required/i.test(text)) return 'This needs a code.';
  if (/\bcode\b/i.test(text) && !/(status|error|exit) code/i.test(text)) return 'That code is not right. Try again.';
  if (e?.code === 'unauthorized' || /unauthori[sz]ed/i.test(text)) return 'You are not allowed to do this.';
  if (err === 3 || /connection|disconnected|timed? ?out/i.test(text)) return 'No answer from Home Assistant. Try again in a moment.';
  return 'That did not work. Try again.';
}

/** Send commands to one device, or to several behind one line, and keep the last failure to show. */
export function useAct(target: string | string[]): { act: Act; problem: string | null } {
  const call = useCallService();
  const [problem, setProblem] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const key = Array.isArray(target) ? target.join() : target;

  const act = useCallback<Act>(async (service, data) => {
    const [domain, name] = service.split('.');
    const ids = key.split(',');
    if (alive.current) setProblem(null);
    try {
      await call(domain, name, data, { entity_id: ids.length > 1 ? ids : ids[0] });
      return true;
    } catch (err) {
      if (alive.current) setProblem(plainError(err));
      return false;
    }
  }, [call, key]);

  return { act, problem };
}

/** How long a control believes the finger when Home Assistant says nothing. */
const TRUST = 8000;

/**
 * Show what was just asked for until Home Assistant reports a change. A refusal, or silence,
 * puts the control back.
 */
export function usePending<T>(value: T): [shown: T, ask: (v: T, sent: Promise<boolean>) => void] {
  const [want, setWant] = useState<{ v: T } | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => { setWant(null); }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const ask = (v: T, sent: Promise<boolean>) => {
    const mine = { v };
    setWant(mine);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setWant(null), TRUST);
    void sent.then((ok) => { if (!ok) setWant((w) => (w === mine ? null : w)); });
  };
  return [want ? want.v : value, ask];
}

/**
 * A number set by buttons or a dial. Several quick presses are one command; leaving before it
 * is sent sends it, so a press is never lost.
 */
export function useTarget(value: number, send: (v: number) => Promise<boolean>): {
  shown: number;
  /** Follow the finger without sending. */
  live: (v: number) => void;
  /** Send once the presses stop. */
  set: (v: number, wait?: number) => void;
} {
  const [want, setWant] = useState<number | null>(null);
  const due = useRef<{ v: number; timer: number } | null>(null);
  const trust = useRef<number>(undefined);
  const latest = useRef(send);
  latest.current = send;

  const fire = useCallback((v: number) => {
    due.current = null;
    window.clearTimeout(trust.current);
    trust.current = window.setTimeout(() => setWant(null), TRUST);
    void latest.current(v).then((ok) => { if (!ok && !due.current) setWant(null); });
  }, []);
  useEffect(() => { if (!due.current) setWant(null); }, [value]);
  useEffect(() => () => {
    window.clearTimeout(trust.current);
    if (due.current) { window.clearTimeout(due.current.timer); void latest.current(due.current.v); due.current = null; }
  }, []);

  return {
    shown: want ?? value,
    live: setWant,
    set: (v, wait = 600) => {
      setWant(v);
      if (due.current) window.clearTimeout(due.current.timer);
      due.current = { v, timer: window.setTimeout(() => fire(v), wait) };
    },
  };
}
