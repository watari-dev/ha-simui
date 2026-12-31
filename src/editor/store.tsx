// The editor's own state: what is selected, which panel is open, the working copy of the
// page's cards, and undo.
//
// The dashboard store owns the saved config. This one never writes to storage: every change
// goes through `change`, which keeps one undo step per gesture, shows the result at once and
// hands it to the dashboard store a moment later.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { arrayMove } from '../util';
import { useDashboard, useRoute } from '../dashboard/store';
import type { Block } from '../dashboard/types';
import { prune, savedBlocks, surfaceKey } from './blockEdits';
import { detachBlock } from './clipboard';
import { HistoryRing, type CoalesceKey } from './history';
import { useShortcuts } from './useShortcuts';
import type { BlockConfig, EditorActions, EditorPanel, EditorState, Selection } from './types';

const COMMIT_MS = 350;
const NOTHING: Selection = { kind: 'none' };

export type EditorValue = EditorState & EditorActions;

const Ctx = createContext<EditorValue | null>(null);

export function useEditor(): EditorValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useEditor must be used inside <EditorProvider>');
  return v;
}

/** For parts that also render outside the editor: `null` instead of throwing. */
export const useEditorOptional = (): EditorValue | null => useContext(Ctx);

export function EditorProvider({ children }: { children: ReactNode }) {
  const { config, editing, setEditing, mutateBlocks } = useDashboard();
  const route = useRoute();
  const key = surfaceKey(route);
  const room = route.kind === 'room' ? config?.rooms.find((r) => r.id === route.id) : undefined;

  // Editing belongs to one page. Going anywhere else, even with the browser's Back
  // button, ends it.
  const [on, setOn] = useState<string | null>(null);
  const active = on === key;
  const [stage, setStage] = useState<EditorState['stage']>('cards');
  const [blocks, setBlocks] = useState<BlockConfig[]>([]);
  const [selection, setSelection] = useState<Selection>(NOTHING);
  const [panel, setPanel] = useState<EditorPanel>('none');

  const history = useRef(new HistoryRing());
  const copied = useRef<BlockConfig | null>(null);
  const seeded = useRef<string | null>(null);
  const touched = useRef(false);
  const unchanged = useRef<(() => void) | undefined>(undefined);
  const live = useRef({ blocks, selection, key, room });
  live.current = { blocks, selection, key, room };

  // `write` is kept with the page it was made for: a page change must not send the last
  // edits to the next page.
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; write: () => void } | null>(null);
  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    p.write();
  }, []);

  // For the page it was made on, wherever somebody is by the time it is saved.
  const toPage = (fn: (b: Block[]) => Block[]) => mutateBlocks(route, fn);
  const save = useRef(toPage);
  save.current = toPage;
  const show = useCallback((next: BlockConfig[], sel?: Selection) => {
    live.current.blocks = next;
    setBlocks(next);
    if (sel) {
      live.current.selection = sel;
      setSelection(sel);
    }
    if (pending.current) clearTimeout(pending.current.timer);
    const to = save.current;
    pending.current = { write: () => to(() => next as Block[]), timer: setTimeout(flush, COMMIT_MS) };
  }, [flush]);

  /** The one way to change cards. `gesture` folds quick repeats into one undo step. */
  const change = useCallback((fn: (b: BlockConfig[]) => BlockConfig[], sel?: Selection, gesture: CoalesceKey = null) => {
    const now = live.current;
    const next = fn(now.blocks);
    if (next === now.blocks) return;
    history.current.push({ blocks: now.blocks, selection: now.selection }, gesture);
    touched.current = true;
    show(next, sel);
  }, [show]);

  const reset = useCallback(() => {
    setSelection(NOTHING);
    setPanel('none');
    history.current.clear();
    seeded.current = null;
  }, []);

  // Fill the working copy once. A category or Home gets its own copy a render after
  // editing begins, so wait for it. Later config changes are our own edits coming back.
  useEffect(() => {
    if (!active || seeded.current === key) return;
    const saved = savedBlocks(config, route);
    if (!saved) return;
    seeded.current = key;
    live.current.blocks = saved;
    setBlocks(saved);
  }, [active, key, config]); // eslint-disable-line react-hooks/exhaustive-deps

  const exit = useCallback((opts?: { discard?: boolean }) => {
    if (opts?.discard) {
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
    } else flush();
    if (!opts?.discard && !touched.current) unchanged.current?.();
    unchanged.current = undefined;
    setOn(null);
    setEditing(false);
    reset();
  }, [flush, reset, setEditing]);

  // Left by navigation instead of Done.
  useEffect(() => {
    if (on && (on !== key || !editing)) exit();
  }, [on, key, editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Closing the app or reloading must not lose the last change, so write it before that.
    const now = () => { if (document.visibilityState === 'hidden' && pending.current) flushSync(flush); };
    const leave = () => { if (pending.current) flushSync(flush); };
    document.addEventListener('visibilitychange', now);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('pagehide', leave);
      flush();
    };
  }, [flush]);

  const actions = useMemo(() => {
    const select = (s: Selection) => {
      live.current.selection = s;
      setSelection(s);
    };
    const swap = (id: string, fn: (b: BlockConfig) => BlockConfig, gesture?: string) =>
      change((all) => all.map((b) => (b.id === id ? fn(b) : b)), undefined, gesture ?? null);
    const insertBlock = (block: BlockConfig, index?: number) => {
      change((all) => {
        const next = [...all];
        next.splice(index ?? next.length, 0, block);
        return next;
      }, { kind: 'block', blockId: block.id });
    };
    const step = (dir: 'undo' | 'redo') => {
      const back = history.current[dir]({ blocks: live.current.blocks, selection: live.current.selection });
      if (!back) return;
      // Stay on the same card if it is still there.
      const sel = live.current.selection;
      const card = sel.kind === 'none' ? undefined : back.blocks.find((b) => b.id === sel.blockId);
      const here = card && (sel.kind !== 'tile' || card.entityIds.includes(sel.entityId));
      show(back.blocks, here ? sel : NOTHING);
      if (!here) setPanel('none');
    };

    const a: Omit<EditorActions, 'exit'> = {
      enter: (opts) => {
        const now = live.current;
        reset();
        touched.current = false;
        unchanged.current = opts?.onUnchanged;
        setStage(now.room && !now.room.custom ? 'lines' : 'cards');
        setOn(now.key);
      },
      openCards: () => setStage('cards'),

      selectBlock: (blockId) => select({ kind: 'block', blockId }),
      selectTile: (blockId, entityId) => select({ kind: 'tile', blockId, entityId }),
      clearSelection: () => select(NOTHING),

      openGallery: () => setPanel('gallery'),
      openInspector: () => setPanel('inspector'),
      openTemplates: () => setPanel('templates'),
      closePanel: () => setPanel('none'),
      stepBack: () => {
        const sel = live.current.selection;
        if (sel.kind === 'tile') return select({ kind: 'block', blockId: sel.blockId });
        setPanel('none');
        select(NOTHING);
      },

      insertBlock,
      replaceBlocks: (next) => { change(() => next, NOTHING); setPanel('none'); },
      updateBlock: (id, patch) => swap(id, (b) => ({ ...b, ...patch }), `block:${id}:${Object.keys(patch)[0]}`),
      updateTile: (id, entityId, patch) =>
        swap(id, (b) => {
          const tiles = { ...b.tiles, [entityId]: prune({ ...b.tiles?.[entityId], ...patch }) };
          if (!Object.keys(tiles[entityId]).length) delete tiles[entityId];
          return { ...b, tiles: Object.keys(tiles).length ? tiles : undefined };
        }, `tile:${id}:${entityId}:${Object.keys(patch)[0]}`),
      addEntities: (id, ids) => swap(id, (b) => ({ ...b, entityIds: [...new Set([...b.entityIds, ...ids])] })),
      removeEntity: (id, entityId) =>
        swap(id, (b) => {
          const tiles = { ...b.tiles };
          delete tiles[entityId];
          return { ...b, entityIds: b.entityIds.filter((x) => x !== entityId), tiles: Object.keys(tiles).length ? tiles : undefined };
        }),
      moveEntity: (id, from, to) => swap(id, (b) => ({ ...b, entityIds: arrayMove(b.entityIds, from, to) })),
      moveBlock: (from, to) =>
        change((all) => (from === to || !all[from] || !all[to] ? all : arrayMove(all, from, to))),
      resizeBlock: (id, span) => swap(id, (b) => ({ ...b, span }), `block:${id}:span`),
      removeBlock: (id) => {
        const sel = live.current.selection;
        const gone = sel.kind !== 'none' && sel.blockId === id;
        change((all) => all.filter((b) => b.id !== id), gone ? NOTHING : undefined);
        if (gone) setPanel('none');
      },
      duplicateBlock: (id) => {
        const all = live.current.blocks;
        const at = all.findIndex((b) => b.id === id);
        if (at >= 0) insertBlock(detachBlock(all[at]), at + 1);
      },
      copyBlock: (id) => {
        const src = live.current.blocks.find((b) => b.id === id);
        if (src) copied.current = detachBlock(src);
      },
      pasteBlock: () => { if (copied.current) insertBlock(detachBlock(copied.current)); },
      undo: () => step('undo'),
      redo: () => step('redo'),
    };
    return a;
  }, [change, reset, show]);

  useShortcuts(active && stage === 'cards', panel, live, actions);

  const { canUndo, canRedo } = history.current;
  // The same object until editing changes: opening a page must not draw everything that asks about editing.
  const value = useMemo<EditorValue>(
    () => ({ active, stage, dirtyBlocks: blocks, selection, panel, ...actions, exit, canUndo, canRedo }),
    [active, stage, blocks, selection, panel, actions, exit, canUndo, canRedo],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
