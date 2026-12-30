import type { HassEntity } from '../../types';
import { friendly } from '../../util';

// The pictures from the lines on Home, big. They only show; the controls are under them.

/** `open` is 0–100. */
export function CoverScene({ e, open }: { e: HassEntity; open: number }) {
  const kind = String(e.attributes.device_class ?? '');
  if (/garage/.test(kind)) {
    return <span className="sd-scene is-garage" aria-hidden><i style={{ transform: `translateY(-${open * 0.86}%)` }} /></span>;
  }
  if (kind === 'gate') return <span className="sd-scene is-gate" aria-hidden><i style={{ transform: `translateX(${open * 0.82}%)` }} /></span>;
  if (kind === 'door') return <DoorScene open={open > 0} />;
  if (kind === 'window') return <span className="sd-scene is-glass" aria-hidden><i style={{ transform: `translateX(${open * 0.46}%)` }} /></span>;
  if (kind === 'curtain' || /curtain|drape|sheer/i.test(friendly(e))) {
    const width = `${50 - open * 0.41}%`;
    return <span className={`sd-scene is-curtain${/sheer/i.test(friendly(e)) ? ' is-sheer' : ''}`} aria-hidden><i style={{ width }} /><i style={{ width }} /></span>;
  }
  return <span className="sd-scene is-blind" aria-hidden><i style={{ height: `${Math.max(7, 100 - open)}%` }} /></span>;
}

export function DoorScene({ open }: { open: boolean }) {
  return <span className={`sd-door${open ? ' is-open' : ''}`} aria-hidden><i /></span>;
}
