import { startTransition } from 'react';

// Things that are drawn one after the other, a few in each frame, so none of them holds up a tap.

/** Whose turn it is about: things on a page that waits out of sight let the open page go first. */
export interface Whose { waiting: boolean }
interface Turn { draw: () => void; whose: Whose; cost: number }

/** How much is drawn at a time: about this many pixels of cards. */
const PIECE = 420;

const line = new Set<Turn>();
let stop: (() => void) | null = null;

/** When the browser has nothing better to do. Safari cannot say, so there it is a short wait. */
export const whenIdle = (f: () => void): (() => void) => {
  if (!window.requestIdleCallback) { const t = window.setTimeout(f, 50); return () => window.clearTimeout(t); }
  const id = window.requestIdleCallback(f);
  return () => window.cancelIdleCallback(id);
};
/** After the next picture is on the screen. */
export const afterFrame = (f: () => void): (() => void) => {
  let timer = 0;
  const frame = requestAnimationFrame(() => { timer = window.setTimeout(f); });
  return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
};

function plan() {
  stop?.();
  stop = !line.size ? null : [...line].some((t) => !t.whose.waiting) ? afterFrame(next) : whenIdle(next);
}
function next() {
  stop = null;
  const all = [...line];
  const open = all.filter((t) => !t.whose.waiting);
  let left = PIECE;
  const now: Turn[] = [];
  for (const t of open.length ? open : all) { if (now.length && t.cost > left) break; now.push(t); left -= t.cost; }
  now.forEach((t) => line.delete(t));
  startTransition(() => now.forEach((t) => t.draw()));
  plan();
}

/** `cost`: about how tall it is. Call what comes back when it is not needed any more. */
export function inTurn(draw: () => void, whose: Whose, cost: number): () => void {
  const t = { draw, whose, cost };
  line.add(t);
  if (!stop || !whose.waiting) plan();
  return () => { line.delete(t); };
}
