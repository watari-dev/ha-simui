import { useCallback, useEffect, useRef, useState, type HTMLAttributes } from 'react';

/** A row of buttons that scrolls sideways when it does not fit. An end with more behind it fades. */
export function SideScroll({ at, className, ...rest }: HTMLAttributes<HTMLDivElement> & {
  /** Which button is the chosen one. It is brought into view when this changes. */
  at: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState('');
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore(`${left ? ' more-left' : ''}${right ? ' more-right' : ''}`);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // It always reports once, right after the page was laid out: reading sizes there costs nothing.
    let first = true;
    const ro = new ResizeObserver(() => {
      const on = first && el.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]');
      first = false;
      if (on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
      measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [at, measure]);
  return <div {...rest} ref={ref} className={`sh-side${more}${className ? ` ${className}` : ''}`} onScroll={measure} />;
}
