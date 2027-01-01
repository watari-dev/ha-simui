import { useCallback, useEffect, useId, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useOverlayRoot } from './OverlayRoot';
import { tapped } from './tapped';

interface SheetProps {
  open: boolean;
  title?: string;
  /** The room, under the title. */
  subtitle?: string;
  /** An extra class, for a sheet with its own shape (a live camera). */
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

/** It grows out of what was pressed: how far that is from the middle, the top and the bottom of the window. Nothing is measured for it. */
function growFrom(): CSSProperties | undefined {
  const at = tapped();
  return at ? { '--from-x': `${Math.round(at.x - window.innerWidth / 2)}px`, '--from-top': `${Math.round(at.y)}px`, '--from-bottom': `${Math.round(window.innerHeight - at.y)}px` } as CSSProperties : undefined;
}

const FOCUSABLE =
  'a[href],area[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** The focused element in the same tree: `document` sees only Home Assistant's outer shell. */
const focusedIn = (el: HTMLElement | null): HTMLElement | null =>
  (el?.getRootNode() as Document | ShadowRoot | undefined)?.activeElement as HTMLElement | null;

/**
 * The native detail Sheet (tap = bottom sheet on phone /
 * popover on desktop). A portal to <body>: a dim backdrop (click / Esc to close)
 * plus a panel that slides up from the bottom on narrow viewports and centres as
 * a popover on wide ones. It grows out of what was pressed, quickly. Traps focus while open and restores it on close; role=dialog +
 * aria-modal. Dependency-free beyond React + lucide.
 */
export function Sheet({ open, title, subtitle, className, onClose, children }: SheetProps) {
  const overlayRoot = useOverlayRoot();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const labelId = useId();
  const from = useMemo(() => (open ? growFrom() : undefined), [open]);

  // Esc to close + focus trap, scoped to the lifetime of an open sheet.
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // A dialog of Home Assistant's own, over ours, gets its keys first.
      const at = e.composedPath()[0];
      if (at instanceof Element && at !== document.body && at.getRootNode() !== panelRef.current?.getRootNode()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = focusedIn(panel);
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return;
    restoreRef.current = focusedIn(panelRef.current);
    document.addEventListener('keydown', onKeyDown, true);
    // Move focus into the sheet (what asks for it, else the first focusable, else the panel itself).
    const panel = panelRef.current;
    const target = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOCUSABLE) ?? panel;
    // It costs a layout: first the sheet, then this.
    let timer = 0;
    const frame = requestAnimationFrame(() => { timer = window.setTimeout(() => { if (!panel?.contains(focusedIn(panel))) target?.focus(); }); });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown, true);
      restoreRef.current?.focus?.();
    };
  }, [open, onKeyDown]);

  if (!open) return null;

  return createPortal(
    <div className="simui-overlay simui-sheet-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className={`simui-sheet${from ? ' is-grown' : ''}${className ? ` ${className}` : ''}`}
        style={from}
        role="dialog"
        aria-modal="true"
        aria-label={title ? undefined : 'Details'}
        aria-labelledby={title ? labelId : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <header className="simui-sheet-head">
            <h2 id={labelId} className="simui-sheet-title">{title}{subtitle && <span className="simui-sheet-sub">{subtitle}</span>}</h2>
            <button className="simui-iconbtn-h" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </header>
        )}
        <div className="simui-sheet-body">{children}</div>
      </div>
    </div>,
    overlayRoot ?? document.body,
  );
}
