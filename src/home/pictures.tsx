// Small pictures of the thing itself, so its state reads without words: a blind that is
// half down looks half down. All 44px in a line; `big` fills a small room's card.

const cls = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** A window with a blind. `open` is 0–100. */
export function BlindPicture({ open, sheer, big }: { open: number; sheer?: boolean; big?: boolean }) {
  return (
    <span className={cls('sh-win', sheer && 'is-sheer', big && 'is-big')} aria-hidden>
      <i style={{ height: `${Math.max(big ? 6 : 10, 100 - open)}%` }} />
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

export function GaragePicture({ open, big }: { open: number; big?: boolean }) {
  return (
    <span className={cls('sh-garage', big && 'is-big')} aria-hidden>
      <i style={{ transform: `translateY(-${open * 0.84}%)` }} />
    </span>
  );
}

const BLADES = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  const r = i % 3 ? 10 : 6;
  const p = (d: number) => `${(19 + Math.cos(a) * d).toFixed(1)} ${(19 + Math.sin(a) * d).toFixed(1)}`;
  return `M${p(r)}L${p(17)}`;
}).join('');

export function FanPicture({ on, speed }: { on: boolean; speed?: number }) {
  return (
    <svg
      className={cls('sh-fan', on && 'is-on')}
      viewBox="0 0 38 38"
      aria-hidden
      style={on && speed ? { animationDuration: `${(2.6 - speed * 0.018).toFixed(2)}s` } : undefined}
    >
      <path d={BLADES} />
    </svg>
  );
}
