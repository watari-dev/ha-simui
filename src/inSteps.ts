// Long work in short pieces, so a tap or a frame never waits for all of it.

/** How long one piece may take. The step that passes it ends it. */
const PIECE = 3;

/** Let the browser do what is waiting: a tap, a frame. */
export const breath = (): Promise<void> => new Promise((go) => {
  // Not `setTimeout`: the browser makes the later ones in a row 4 ms long.
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); go(); };
  port2.postMessage(0);
});

/** Do it all now. */
export function atOnce<T>(steps: Generator<void, T>): T {
  for (;;) { const s = steps.next(); if (s.done) return s.value; }
}

/** Do it with pauses. Each `yield` is a place where it may pause. */
export async function inSteps<T>(steps: Generator<void, T>): Promise<T> {
  for (;;) {
    await breath();
    const until = performance.now() + PIECE;
    do { const s = steps.next(); if (s.done) return s.value; } while (performance.now() < until);
  }
}
