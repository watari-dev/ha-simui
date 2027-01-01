import { useEffect, useMemo, useState } from 'react';
import { Power, Undo2 } from 'lucide-react';
import { useAggregate, useCallService, useHassSource } from '../hass/context';
import { litLamps } from './now';
import { remember } from './wasOn';
import type { Line } from './model';

/** Long enough to notice that a wrong room went dark. */
const UNDO_FOR = 8000;

/** Turns off every light in `lines`, and can bring back exactly the ones it turned off. */
export function useAllOff(lines: Line[]) {
  const source = useHassSource();
  const call = useCallService();
  const ids = useMemo(() => [...new Set(lines.flatMap((l) => l.ids))], [lines]);
  const any = useAggregate((s) => ids.some((id) => s[id]?.state === 'on'), ids);
  const [was, setWas] = useState<{ id: string; brightness?: number }[] | null>(null);
  useEffect(() => {
    if (!was) return;
    const t = window.setTimeout(() => setWas(null), UNDO_FOR);
    return () => window.clearTimeout(t);
  }, [was]);

  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!failed) return;
    const t = window.setTimeout(() => setFailed(false), 4000);
    return () => window.clearTimeout(t);
  }, [failed]);
  // "Undo" stands for something that was done, so it goes when Home Assistant did not do it.
  const send = (service: string, id: string[], data?: Record<string, unknown>) =>
    void Promise.resolve(call('light', service, data, { entity_id: id })).catch(() => { setWas(null); setFailed(true); });
  const off = () => {
    const states = source.getStates();
    const lamps = litLamps(lines, states);
    if (!lamps.length) return;
    remember(ids, states);
    setFailed(false);
    setWas(lamps.map((id) => ({ id, brightness: Number(states[id].attributes.brightness) || undefined })));
    send('turn_off', lamps);
  };
  const undo = () => {
    // Lamps that shone alike come back with one command.
    const alike = new Map<number | undefined, string[]>();
    for (const w of was ?? []) alike.set(w.brightness, [...(alike.get(w.brightness) ?? []), w.id]);
    for (const [brightness, id] of alike) send('turn_on', id, brightness ? { brightness } : undefined);
    setWas(null);
  };
  return { any, off, undo, canUndo: !!was, failed };
}

/** "All off", and for a few seconds after it "Undo". Nothing when it is dark already. */
export function AllOff({ lines, label = 'All off' }: { lines: Line[]; label?: string }) {
  const { any, off, undo, canUndo, failed } = useAllOff(lines);
  if (canUndo) return <button type="button" className="sh-act" onClick={undo}><Undo2 size={14} aria-hidden />Undo</button>;
  return any ? <button type="button" className="sh-act" aria-label={label === 'All off' ? 'Turn all lights off' : label} onClick={off}><Power size={14} aria-hidden />{failed ? 'Did not work' : label}</button> : null;
}
