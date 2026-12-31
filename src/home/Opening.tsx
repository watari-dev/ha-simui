import { startTransition, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Route } from '../dashboard/navigation';
import { useKioskOptional } from '../dashboard/kioskMode';
import { useFrameSize } from './Frame';
import { setColumns } from './HomeRooms';
import { isSmall } from './now';
import type { HomeModel } from './model';

/**
 * The first draw. The empty frame comes first and is measured, and then the real page is made in
 * short pieces beside it. Without this the page would measure itself half-way, and be made in one go.
 */
export function Opening({ model, route, children }: { model: HomeModel | null; route: Route; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? children : model ? <Empty model={model} route={route} onReady={() => startTransition(() => setOpen(true))} />
    : <div className="simui-msg is-wait">Loading your home…</div>;
}

function Empty({ model, route, onReady }: { model: HomeModel; route: Route; onReady: () => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const size = useFrameSize(frame);
  const { enabled: kiosk } = useKioskOptional();
  const list = size === 'wide' && !kiosk && !isSmall(model);
  useLayoutEffect(() => {
    if (!size) return;
    if (page.current) setColumns(page.current.clientWidth, route.kind === 'home' && !kiosk ? [340, 360, 170] : [340, 360]);
    onReady();
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={frame} className={`sh-frame${list ? ' has-list' : ''}`}>
      {list && <div className="sh sh-list" />}
      <main>{size && <div className="sh"><div className={`sh-in${route.kind === 'home' ? ' is-glance' : ''}`}><div ref={page} className="sh-body" /></div></div>}</main>
    </div>
  );
}
