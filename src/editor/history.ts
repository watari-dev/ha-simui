import type { EditorSnapshot } from './types';

/** Edits with the same key, close together, are one gesture: typing a name, dragging a size. */
export type CoalesceKey = string | null;

const LIMIT = 50;
const GESTURE_MS = 600;

/** Undo and redo. Snapshots are never changed after they are made, so no copies are needed. */
export class HistoryRing {
  private back: EditorSnapshot[] = [];
  private ahead: EditorSnapshot[] = [];
  private lastKey: CoalesceKey = null;
  private lastAt = 0;

  get canUndo() { return this.back.length > 0; }
  get canRedo() { return this.ahead.length > 0; }

  /** Call with the state as it was, just before a change. */
  push(present: EditorSnapshot, key: CoalesceKey = null, now = Date.now()): void {
    const same = key !== null && key === this.lastKey && now - this.lastAt <= GESTURE_MS && this.back.length > 0;
    this.lastKey = key;
    this.lastAt = now;
    this.ahead = [];
    if (!same) this.back = [...this.back, present].slice(-LIMIT);
  }

  undo(present: EditorSnapshot): EditorSnapshot | null {
    const prev = this.back.pop() ?? null;
    if (prev) this.ahead.push(present);
    this.lastKey = null;
    return prev;
  }

  redo(present: EditorSnapshot): EditorSnapshot | null {
    const next = this.ahead.pop() ?? null;
    if (next) this.back.push(present);
    this.lastKey = null;
    return next;
  }

  clear(): void {
    this.back = [];
    this.ahead = [];
    this.lastKey = null;
  }
}
