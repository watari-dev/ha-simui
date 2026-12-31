import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePage } from '../dashboard/page';
import { inTurn } from '../inTurn';

/** Mostly graphs, which are a lot of work: one at a time. */
const GRAPH = 1000;

/** Draws its content once it comes near the screen. Until then it keeps `height` free. */
export function Near({ height, children }: { height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const page = usePage();
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    let leave: (() => void) | undefined;
    const io = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) leave ??= inTurn(() => setNear(true), page, GRAPH); }, { rootMargin: '800px 0px' });
    io.observe(ref.current);
    return () => { io.disconnect(); leave?.(); };
  }, [near, page]);
  return near ? <>{children}</> : <div ref={ref} style={{ height }} aria-hidden />;
}
