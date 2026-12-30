import { useEffect, useRef } from 'react';
import { Search } from 'lucide-react';

/** The 44px search pill of the gallery and the device picker. */
export function SearchField({ value, label, onChange }: { value: string; label: string; onChange: (q: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  // With a mouse, start typing at once. On a phone the keyboard would hide the list.
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return;
    const f = requestAnimationFrame(() => ref.current?.focus()); // after the sheet has placed focus
    return () => cancelAnimationFrame(f);
  }, []);
  return (
    <label className="simui-search">
      <Search size={17} aria-hidden />
      <input ref={ref} type="search" value={value} placeholder={label} aria-label={label} enterKeyHint="search" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
