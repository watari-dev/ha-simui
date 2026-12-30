// Carrying one item of a list or grid with a finger or the mouse.
//
// Everything moves by writing styles straight to the elements, so React draws nothing
// until the item is dropped. That keeps it smooth on a slow phone with heavy cards. It
// works out positions from the pointer and the scroller, and it finds that scroller through
// shadow roots: inside Home Assistant the page scrolls outside our tree.

export interface DragPlan {
  /** 'list': one column, the others slide apart. 'grid': a line shows where it will land. */
  mode: 'list' | 'grid';
  /** Holds the items as direct children marked `data-move`. Must be `position: relative`. */
  box: HTMLElement;
  item: HTMLElement;
  /** Where the little label that follows the pointer goes (grid only). */
  layer: HTMLElement | null;
  label: string;
  onDrop: (from: number, to: number) => void;
}

const START = 5; // px before a press becomes a drag
const EDGE = 84; // px from the top or bottom where the page begins to scroll

export const itemsOf = (box: HTMLElement) =>
  [...box.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.dataset.move !== undefined);

/** The element that scrolls, looking out through every shadow root on the way. */
export function scrollerOf(from: HTMLElement): HTMLElement {
  for (let n: Node | null = from; n; n = n.parentNode ?? (n as ShadowRoot).host ?? null) {
    if (!(n instanceof HTMLElement) || n === document.body || n === document.documentElement) continue;
    if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll|overlay/.test(getComputedStyle(n).overflowY)) return n;
  }
  return (document.scrollingElement ?? document.documentElement) as HTMLElement;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function startDrag(e: PointerEvent, { mode, box, item, layer, label, onDrop }: DragPlan): void {
  const x0 = e.clientX;
  const y0 = e.clientY;
  let x = x0;
  let y = y0;
  let lifted = false;
  let frame = 0;
  let items: HTMLElement[] = [];
  let rects: DOMRect[] = [];
  let from = -1;
  let to = -1;
  let gap = 0;
  let scroller = box;
  let scroll0 = 0;
  let chip: HTMLElement | null = null;
  let chipAt = { left: 0, top: 0 };
  let line: HTMLElement | null = null;

  const add = (cls: string, parent: HTMLElement, text = '') => {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    el.setAttribute('aria-hidden', 'true');
    parent.append(el);
    return el;
  };

  const lift = () => {
    items = itemsOf(box);
    from = to = items.indexOf(item);
    if (from < 0) return stop();
    rects = items.map((i) => i.getBoundingClientRect());
    gap = rects.length > 1 ? Math.max(0, rects[1].top - rects[0].bottom) : 0;
    scroller = scrollerOf(box);
    scroll0 = scroller.scrollTop;
    lifted = true;
    box.classList.add('is-sorting');
    item.classList.add('is-lifted');
    if (mode === 'grid') {
      line = add('simui-dropline', box);
      line.hidden = true;
      if (layer) {
        chip = add('simui-dragchip', layer, label);
        chipAt = chip.getBoundingClientRect(); // the layer may not start at the window's corner
      }
    }
  };

  const showLine = (at: number, before: boolean) => {
    if (!line) return;
    line.hidden = to === from;
    const r = rects[at];
    const o = box.getBoundingClientRect();
    const top = r.top - (scroller.scrollTop - scroll0) - o.top;
    const left = r.left - o.left;
    const wide = r.width > o.width * 0.6;
    line.style.cssText = wide
      ? `left:${left}px;width:${r.width}px;height:4px;top:${before ? top - 10 : top + r.height + 6}px`
      : `top:${top}px;height:${r.height}px;width:4px;left:${before ? left - 10 : left + r.width + 6}px`;
  };

  const draw = () => {
    frame = 0;
    if (!lifted) return;
    const view = scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
    const top = Math.max(0, view.top);
    const bottom = Math.min(innerHeight, view.bottom);
    const push = y < top + EDGE ? (y - top - EDGE) / EDGE : y > bottom - EDGE ? (y - bottom + EDGE) / EDGE : 0;
    const was = scroller.scrollTop;
    if (push) scroller.scrollTop = was + Math.round(Math.max(-1, Math.min(1, push)) * 16);
    const slid = scroller.scrollTop - scroll0;

    if (mode === 'list') {
      const dy = y - y0 + slid;
      const mid = rects[from].top + rects[from].height / 2 + dy;
      let next = from;
      rects.forEach((r, i) => {
        const m = r.top + r.height / 2;
        if (i > from && mid > m) next = Math.max(next, i);
        if (i < from && mid < m) next = Math.min(next, i);
      });
      item.style.transform = `translate3d(0, ${dy}px, 0)`;
      if (next !== to) {
        to = next;
        const by = rects[from].height + gap;
        items.forEach((el, i) => {
          if (i !== from) el.style.transform = i > from && i <= to ? `translate3d(0, ${-by}px, 0)` : i < from && i >= to ? `translate3d(0, ${by}px, 0)` : '';
        });
      }
    } else {
      const py = y + slid;
      const away = (r: DOMRect) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - py, 0, py - r.bottom));
      let at = 0;
      rects.forEach((r, i) => { if (away(r) < away(rects[at])) at = i; });
      const r = rects[at];
      const before = r.width > box.clientWidth * 0.6 ? py < r.top + r.height / 2 : x < r.left + r.width / 2;
      to = at + (before ? 0 : 1);
      if (to > from) to -= 1;
      showLine(at, before);
      if (chip) chip.style.transform = `translate3d(${x - chipAt.left + 14}px, ${y - chipAt.top + 14}px, 0)`;
    }
    if (push && scroller.scrollTop !== was) frame = requestAnimationFrame(draw);
  };
  const soon = () => { if (!frame) frame = requestAnimationFrame(draw); };

  const onMove = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    x = m.clientX;
    y = m.clientY;
    if (!lifted) {
      if (Math.hypot(x - x0, y - y0) < START) return;
      lift();
    }
    soon();
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('scroll', soon, true);
    window.removeEventListener('blur', onCancel);
    window.removeEventListener('keydown', onKey, true);
    if (!lifted) return;
    lifted = false;
    chip?.remove();
    line?.remove();
    items.forEach((el) => { el.style.transform = ''; });
    box.classList.remove('is-sorting');
    item.classList.remove('is-lifted');
  };

  const onUp = (u: PointerEvent) => {
    if (u.pointerId !== e.pointerId) return;
    if (!lifted) return stop();
    cancelAnimationFrame(frame);
    draw();
    const seen = item.getBoundingClientRect().top;
    stop();
    // The browser sends a click after this: it belongs to the drag, not to the card.
    const eat = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener('click', eat, true);
    window.setTimeout(() => window.removeEventListener('click', eat, true), 60);
    if (to !== from) onDrop(from, to);
    if (mode === 'list' && !calm()) {
      const dy = seen - item.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) item.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
  };
  const onCancel = () => stop();
  const onKey = (k: KeyboardEvent) => {
    if (k.key !== 'Escape' || !lifted) return;
    k.preventDefault();
    k.stopPropagation();
    stop();
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('scroll', soon, { capture: true, passive: true });
  window.addEventListener('blur', onCancel);
  window.addEventListener('keydown', onKey, true);
}
