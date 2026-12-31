// Where you are, kept in the address (`#/room/kitchen`), so Back, Forward and a reload work.
//
// An open sheet is a step too: Back closes it and leaves the page behind it alone. The phone's
// More, the find box and editing count as sheets (`simui:…`), so Back closes those as well.
// Every page remembers how far it was scrolled, so going back does not start at the top.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

export type Route =
  | { kind: 'home' }
  | { kind: 'room'; id: string }
  | { kind: 'category'; id: string };

/** `category/lights`, `room/<id>`, `home`. */
function parseRoute(path: string): Route {
  const [kind, id] = path.replace(/^\/+/, '').split('/');
  if (kind === 'category' && id) return { kind: 'category', id };
  if (kind === 'room' && id) return { kind: 'room', id };
  return { kind: 'home' };
}

const pathOf = (r: Route): string => (r.kind === 'home' ? '' : `${r.kind}/${r.id}`);

// The hash, not the path: Home Assistant's own router reads the path.
const readPath = (): string => location.hash.replace(/^#\/?/, '');
const SHEET = 'simuiSheet';
const inSheet = () => !!(history.state as Record<string, unknown> | null)?.[SHEET];
const withoutSheet = () => { const { [SHEET]: _, ...rest } = (history.state ?? {}) as Record<string, unknown>; return rest; };

/** Things that open over a page and are not a device. */
export const MORE = 'simui:more', FIND = 'simui:find', ARRANGE = 'simui:arrange', EDIT = 'simui:edit';

/** How far down the page that is opening will start. Then all of it has to be there at once. */
export const landing = { y: 0 };

export interface Navigation {
  route: Route;
  goHome: () => void;
  openRoom: (id: string) => void;
  openCategory: (id: string) => void;
  /** Used by a tile's `navigate` action. */
  navigate: (path: string) => void;
  sheetEntityId: string | null;
  openSheet: (entityId: string) => void;
  /** Close what is open, or only `one` if it is that. */
  closeSheet: (one?: unknown) => void;
  /** Home, at its top, with nothing open: a tablet that nobody touches. */
  startOver: () => void;
}

export function useNavigation(onLeave: () => void): Navigation {
  const [route, setRoute] = useState<Route>(() => parseRoute(readPath()));
  const [sheetEntityId, setSheet] = useState<string | null>(null);
  const sheet = useRef<string | null>(null);
  /** Our own `history.back()` is on its way. */
  const closing = useRef(false);
  const now = useRef(route);
  const places = useRef(new Map<string, number>());
  const to = useRef<number | null>(null);
  const toTop = useRef(false);
  const leave = useRef(onLeave);
  leave.current = onLeave;

  const nav = useMemo(() => {
    const show = (id: string | null) => { sheet.current = id; setSheet(id); };
    const move = (r: Route, back: boolean) => {
      const [from, next] = [pathOf(now.current), pathOf(r)];
      places.current.set(from, window.scrollY);
      // Home is where people come back to, by any button. Home on Home goes to its top.
      to.current = from !== next && (back || r.kind === 'home') ? places.current.get(next) ?? 0 : 0;
      landing.y = to.current;
      now.current = r;
      setRoute(r);
      if (from === next) window.scrollTo?.(0, 0);
    };
    const goTo = (r: Route) => {
      leave.current();
      const next = `#/${pathOf(r)}`;
      const same = pathOf(r) === pathOf(now.current);
      if (sheet.current && inSheet()) {
        // The page takes the sheet's place in the history: Back skips the sheet.
        if (same) history.back(); else history.replaceState(withoutSheet(), '', next);
        show(null);
        move(r, false);
        return;
      }
      // Before the address: changing it calls `heard` there and then.
      show(null);
      move(r, false);
      // While our own step back is on its way, `heard` writes the address.
      if (!same && !closing.current) location.hash = next;
    };
    const closeSheet = (one?: unknown) => {
      if (!sheet.current || (typeof one === 'string' && one !== sheet.current)) return;
      show(null);
      if (inSheet() && !closing.current) { closing.current = true; history.back(); }
    };
    const openSheet = (id: string) => {
      const first = !sheet.current;
      show(id);
      if (first && !closing.current) history.pushState({ ...(history.state ?? {}), [SHEET]: true }, '');
    };
    const startOver = () => {
      places.current.clear();
      if (now.current.kind !== 'home') goTo({ kind: 'home' });
      else if (sheet.current) { toTop.current = true; closeSheet(); } else window.scrollTo?.(0, 0);
    };
    return {
      startOver,
      goHome: () => goTo({ kind: 'home' }),
      openRoom: (id: string) => goTo({ kind: 'room', id }),
      openCategory: (id: string) => goTo({ kind: 'category', id }),
      navigate: (path: string) => goTo(parseRoute(path)),
      openSheet,
      closeSheet,
      /** Back, Forward, or an address typed by hand. */
      heard: () => {
        if (closing.current) {
          closing.current = false;
          // The browser puts back the height the page had, right after this.
          if (toTop.current) { toTop.current = false; window.setTimeout(() => window.scrollTo?.(0, 0), 60); }
          // Another sheet was opened before our step back arrived.
          if (sheet.current) history.pushState({ ...withoutSheet(), [SHEET]: true }, '');
          // Or another page was: it goes where the sheet was, so Back finds the page the sheet was on.
          else if (readPath() !== pathOf(now.current)) history.pushState(withoutSheet(), '', `#/${pathOf(now.current)}`);
          return;
        }
        if (sheet.current && !inSheet()) show(null);
        // Forward, into a sheet that is long gone: that step is just the page now.
        if (!sheet.current && inSheet()) history.replaceState(withoutSheet(), '');
        const r = parseRoute(readPath());
        if (pathOf(r) !== pathOf(now.current)) { leave.current(); move(r, true); }
      },
    };
  }, []);

  useEffect(() => {
    // Reloaded with a sheet open: the sheet is gone, so its step means nothing.
    if (inSheet()) history.replaceState(withoutSheet(), '');
    window.addEventListener('popstate', nav.heard);
    window.addEventListener('hashchange', nav.heard);
    return () => { window.removeEventListener('popstate', nav.heard); window.removeEventListener('hashchange', nav.heard); };
  }, [nav]);

  // After the new page is laid out, and before it is painted.
  useLayoutEffect(() => {
    if (to.current === null) return;
    window.scrollTo?.(0, to.current);
    to.current = null;
  }, [route]);

  return { route, sheetEntityId, ...nav };
}
