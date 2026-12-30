import { useEffect, useRef, type RefObject } from 'react';
import type { EditorActions, EditorPanel, Selection } from './types';

const FIELD = /^(INPUT|TEXTAREA|SELECT)$/;

/** ⌘Z, ⇧⌘Z, ⌘C, ⌘V, ⌘D, Delete and Escape while cards are being edited. */
export function useShortcuts(
  on: boolean,
  panel: EditorPanel,
  live: RefObject<{ selection: Selection }>,
  act: Omit<EditorActions, 'exit'>,
) {
  const open = useRef(panel);
  open.current = panel;
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      // A sheet or menu on top has its own keys, and marks the Escape it used.
      if (e.defaultPrevented || !['none', 'inspector'].includes(open.current)) return;
      const path = e.composedPath() as HTMLElement[]; // the real target, even in a shadow tree
      if (path.some((n) => n.classList?.contains('simui-sheet'))) return;
      const sel = live.current.selection;
      if (e.key === 'Escape') return act.stepBack();
      if (FIELD.test(path[0]?.tagName) || path[0]?.isContentEditable) return;

      const run = (fn: () => void) => { e.preventDefault(); fn(); };
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') return run(e.shiftKey ? act.redo : act.undo);
      if (mod && key === 'v') return run(act.pasteBlock);
      if (sel.kind === 'none') return;
      if (mod && key === 'c' && !getSelection()?.toString()) return run(() => act.copyBlock(sel.blockId));
      if (mod && key === 'd') return run(() => act.duplicateBlock(sel.blockId));
      // Backspace while a button in the settings has focus is a slip, not a wish.
      const inSettings = path.some((n) => n.classList?.contains('simui-insp'));
      if ((key === 'delete' || key === 'backspace') && !inSettings) run(() => act.removeBlock(sel.blockId));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on, act, live]);
}
