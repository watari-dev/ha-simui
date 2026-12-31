import { startTransition, useEffect, useRef, useState, type ReactNode } from 'react';

/** Several graphs come near at the same moment. They are drawn one a frame, so none of them holds up a tap. */
const waiting = new Set<() => void>();
let frame = 0;
function next() {
  frame = 0;
  const [draw] = waiting;
  if (!draw) return;
  waiting.delete(draw);
  startTransition(draw);
  if (waiting.size) frame = requestAnimationFrame(next);
}
function inTurn(draw: () => void): () => void {
  waiting.add(draw);
  frame ||= requestAnimationFrame(next);
  return () => { waiting.delete(draw); };
}

/** Draws its content once it comes near the screen. Until then it keeps `height` free. */
export function Near({ height, children }: { height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    let leave: (() => void) | undefined;
    const io = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) leave ??= inTurn(() => setNear(true)); }, { rootMargin: '800px 0px' });
    io.observe(ref.current);
    return () => { io.disconnect(); leave?.(); };
  }, [near]);
  return near ? <>{children}</> : <div ref={ref} style={{ height }} aria-hidden />;
}
