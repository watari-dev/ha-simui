import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { HassSource } from '../types';
import { merge } from './merge';
import { askDashboard, saveDashboard, type Heard, type Loaded } from './storage';
import type { DashboardConfig } from './types';

/**
 * Sends every edit to Home Assistant, and keeps trying when it does not answer. `waiting` is
 * true while an edit is only on this screen, so the person can be told. `show` draws what
 * another device saved.
 */
export function useSaving(source: HassSource, show: (c: DashboardConfig) => void) {
  const [waiting, setWaiting] = useState(false);
  /** Home Assistant never said what it has. Until it does, nothing is written over it. */
  const [unsure, setUnsure] = useState(false);
  const now = useRef({ unsure: false, busy: false, show });
  now.current.show = show;
  const want = useRef<DashboardConfig | null>(null);
  /** The home as it was before the edits that are not saved yet. */
  const base = useRef<DashboardConfig | null>(null);

  const push = useCallback(async () => {
    if (now.current.busy) return;
    now.current.busy = true;
    while (want.current && !now.current.unsure) {
      const c = want.current;
      const ok = await saveDashboard(source, c);
      if (ok) {
        base.current = c;
        if (want.current === c) want.current = null;
      }
      setWaiting(!ok);
      if (!ok) break;
    }
    now.current.busy = false;
  }, [source]);

  const hear = useCallback(({ config, echo }: Heard) => {
    const first = now.current.unsure;
    now.current.unsure = false;
    setUnsure(false);
    if (config && (!echo || first)) {
      if (want.current) want.current = merge(base.current, want.current, config);
      base.current = config;
      now.current.show(want.current ?? config);
    }
    if (want.current) void push();
  }, [push]);

  // After a broken line, look at what is there first: another device may have been busy.
  useEffect(() => {
    if (!waiting && !unsure) return;
    const conn = source.connection;
    let here = true;
    const again = () => void askDashboard(source).then((h) => { if (h && here) hear(h); });
    const t = window.setInterval(again, 15_000);
    conn?.addEventListener('ready', again);
    return () => { here = false; window.clearInterval(t); conn?.removeEventListener('ready', again); };
  }, [waiting, unsure, hear, source]);

  return useMemo(() => ({
    waiting,
    hear,
    start: (loaded: Loaded) => { now.current.unsure = loaded.unsure; setUnsure(loaded.unsure); },
    /** This is on screen without an edit: later edits are measured against it. */
    drawn: (c: DashboardConfig) => { if (!want.current) base.current = c; },
    save: (c: DashboardConfig) => {
      want.current = c;
      if (now.current.unsure) setWaiting(true);
      else void push();
    },
  }), [waiting, hear, push]);
}
