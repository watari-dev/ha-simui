import { createElement, use, type ComponentType, type FunctionComponent, type JSX } from 'react';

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

type PropsOf<T> = T extends ComponentType<infer P> ? P : never;

/**
 * Not React's `lazy`: that one waits even for a part that is already here, and React then keeps
 * the empty place on screen for 300 ms. A part that was warmed is drawn in the same frame.
 */
export function lazyPart<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  let here: ComponentType<PropsOf<M[K]>> | undefined;
  let coming: Promise<void> | undefined;
  const keep = (m: M) => { here = m[name] as ComponentType<PropsOf<M[K]>>; };
  const Part = (props: PropsOf<M[K]>): JSX.Element => {
    if (!here) use((coming ??= part(load).then(keep)));
    return createElement(here as FunctionComponent<object>, props as object);
  };
  /** Fetch it while nobody waits. Without a network nothing happens: it is asked for again when needed. */
  Part.warm = () => load().then(keep, () => {});
  return Part;
}
