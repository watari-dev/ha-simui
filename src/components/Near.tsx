import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Draws its children once they come within a screen of the view. Until then it keeps their place. */
export function Near({ height, children }: { height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    const io = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) setNear(true); }, { rootMargin: '800px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return near ? <>{children}</> : <div ref={ref} style={{ height }} aria-hidden />;
}
