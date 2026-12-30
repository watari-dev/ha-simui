import { lazy, type ComponentType } from 'react';

const KEY = 'simui:reloaded';

const later = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Back on the network, or two minutes later: some phones never say they are back. */
const online = () => (navigator.onLine ? Promise.resolve() : Promise.race([later(120_000), new Promise<void>((r) => window.addEventListener('online', () => r(), { once: true }))]));

/**
 * A part of the app that loads when it is needed. A dropped request is tried again. After an
 * update an open page can ask for a file that is gone: load the page again, once, and it gets
 * the new version.
 */
export async function part<T>(load: () => Promise<T>): Promise<T> {
  try {
    const m = await load().catch(async () => { await online(); await later(1500); return load(); });
    try { sessionStorage.removeItem(KEY); } catch { /* private window */ }
    return m;
  } catch (err) {
    let again = false;
    try {
      again = !sessionStorage.getItem(KEY) && navigator.onLine;
      sessionStorage.setItem(KEY, '1');
    } catch { /* without storage there is no way to try only once */ }
    if (!again) throw err;
    location.reload();
    return new Promise(() => {}); // the page is on its way out
  }
}

export const lazyPart = <M, K extends keyof M>(load: () => Promise<M>, name: K) =>
  lazy(async () => ({ default: (await part(load))[name] as ComponentType<M[K] extends ComponentType<infer P> ? P : never> }));
