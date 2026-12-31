// Small pictures of the thing itself, so its state reads without words: a blind that is
// half down looks half down. All 44px. The sheets draw their own, bigger: dashboard/detail/scenes.tsx.

const cls = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** A window with a blind. `open` is 0–100. */
export function BlindPicture({ open, sheer }: { open: number; sheer?: boolean }) {
  return (
    <span className={cls('sh-win', sheer && 'is-sheer')} aria-hidden>
      <i style={{ height: `${Math.max(10, 100 - open)}%` }} />
    </span>
  );
}

/** A bare window or sliding door: the pane moves aside when open. */
export function PanePicture({ open }: { open: boolean }) {
  return <span className={cls('sh-win is-pane', open && 'is-open')} aria-hidden><i /></span>;
}

export function DoorPicture({ open }: { open: boolean }) {
  return <span className={cls('sh-door', open && 'is-open')} aria-hidden><i /></span>;
}

export function GaragePicture({ open }: { open: number }) {
  return (
    <span className="sh-garage" aria-hidden>
      <i style={{ transform: `translateY(-${open * 0.84}%)` }} />
    </span>
  );
}

/** Four blades round a hub. Spokes alone look like something loading. */
const BLADE = 'M12 10.4C9.6 8.6 9 5.6 10.6 3.4 12 1.6 15.4 2 16 4.4 16.6 6.8 14.6 9.4 12 10.4Z';

export function FanPicture({ on, speed }: { on: boolean; speed?: number }) {
  return (
    <svg
      className={cls('sh-fan', on && 'is-on')}
      viewBox="0 0 24 24"
      aria-hidden
      style={on && speed ? { animationDuration: `${(2.6 - speed * 0.018).toFixed(2)}s` } : undefined}
    >
      {[0, 90, 180, 270].map((a) => <path key={a} d={BLADE} transform={`rotate(${a} 12 12)`} />)}
      <circle cx="12" cy="12" r="1.5" />
    </svg>
  );
}
