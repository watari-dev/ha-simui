import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useOverlayRoot } from '../../components/OverlayRoot';
import { itemsOf, startDrag } from './startDrag';
import './drag.css';

interface Options {
  mode: 'list' | 'grid';
  /** What a screen reader and the label under the pointer call an item. */
  nameOf: (id: string) => string;
  /** Put the item at `from` where the one at `to` is. */
  onMove: (from: number, to: number) => void;
}

export interface Reorder {
  box: RefObject<HTMLDivElement | null>;
  /** For the grip: any pointer drags it, and the arrow keys move the item. */
  grip: { onPointerDown: (e: PointerEvent<HTMLElement>) => void; onKeyDown: (e: KeyboardEvent<HTMLElement>) => void };
  /** For the rest of a card: the mouse only, so a finger still scrolls the page. */
  body: { onPointerDown: (e: PointerEvent<HTMLElement>) => void };
  /** Put this once near the list: it speaks each move. */
  said: React.ReactNode;
}

const EARLIER = ['ArrowUp', 'ArrowLeft'];
const LATER = ['ArrowDown', 'ArrowRight'];

/** Items in `box` carry `data-move={id}`. The handlers never change, so items can be memoised. */
export function useReorder({ mode, nameOf, onMove }: Options): Reorder {
  const box = useRef<HTMLDivElement>(null);
  const layer = useOverlayRoot();
  const [words, setWords] = useState('');
  const now = useRef({ mode, nameOf, onMove, layer });
  now.current = { mode, nameOf, onMove, layer };

  const press = useCallback((e: PointerEvent<HTMLElement>, mouseOnly: boolean) => {
    const item = e.currentTarget.closest<HTMLElement>('[data-move]');
    if (e.button !== 0 || !item || !box.current || (mouseOnly && e.pointerType !== 'mouse')) return;
    const o = now.current;
    startDrag(e.nativeEvent, {
      mode: o.mode, box: box.current, item, layer: o.layer, label: o.nameOf(item.dataset.move!),
      onDrop: (from, to) => flushSync(() => now.current.onMove(from, to)),
    });
  }, []);

  const onKeyDown = useCallback((e: KeyboardEvent<HTMLElement>) => {
    const step = EARLIER.includes(e.key) ? -1 : LATER.includes(e.key) ? 1 : 0;
    const item = e.currentTarget.closest<HTMLElement>('[data-move]');
    if (!step || !item || !box.current || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const all = itemsOf(box.current);
    const from = all.indexOf(item);
    const to = from + step;
    if (to < 0 || to >= all.length) return;
    const grip = e.currentTarget;
    flushSync(() => now.current.onMove(from, to));
    grip.focus({ preventScroll: true }); // moving an element in the page drops its focus
    item.scrollIntoView({ block: 'nearest' });
    setWords(`${now.current.nameOf(item.dataset.move!)}, ${to + 1} of ${all.length}`);
  }, []);

  const grip = useMemo(() => ({ onPointerDown: (e: PointerEvent<HTMLElement>) => press(e, false), onKeyDown }), [press, onKeyDown]);
  const body = useMemo(() => ({ onPointerDown: (e: PointerEvent<HTMLElement>) => press(e, true) }), [press]);
  return { box, grip, body, said: <span className="simui-sr-only" role="status" aria-live="polite">{words}</span> };
}
