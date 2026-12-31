import { useEffect, useState, type ReactNode } from 'react';
import { usePage } from '../dashboard/page';
import { inTurn } from '../inTurn';

/** Drawn when its turn comes. Until then it keeps `height` free. On an open page that is at once, unless `now` is false. */
export function Turn({ height, now = true, children }: { height: number; now?: boolean; children: ReactNode }) {
  const page = usePage();
  const [drawn, setDrawn] = useState(() => now && !page.waiting);
  useEffect(() => {
    if (drawn) return;
    page.left++;
    const leave = inTurn(() => setDrawn(true), page, height);
    return () => { page.left--; leave(); };
  }, [drawn, page]); // eslint-disable-line react-hooks/exhaustive-deps
  return drawn ? <>{children}</> : <div style={{ height }} aria-hidden />;
}
