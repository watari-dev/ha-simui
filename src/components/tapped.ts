// Where the last finger landed, so a sheet can grow out of the thing that was pressed.

let at: { x: number; y: number; t: number } | null = null;

/** Listens once, for as long as the page lives. In the capture phase: a sheet opens before the press bubbles up. */
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { at = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }, { capture: true, passive: true });
}

/** A press that is older belongs to something else: the sheet was opened from the keyboard, or by going back. */
const FRESH = 1200;

/** The press that is opening something now, in the coordinates of the window. */
export const tapped = (): { x: number; y: number } | null => (at && performance.now() - at.t < FRESH ? at : null);
