// Where you are, kept in the address (`#/room/kitchen`), so Back, Forward and a reload work.
//
// An open sheet is a step too: Back closes it and leaves the page behind it alone. The phone's
// More, the find box and editing count as sheets (`simui:…`), so Back closes those as well.
// Every page remembers how far it was scrolled, so going back does not start at the top.

export type Route =
  | { kind: 'home' }
  | { kind: 'room'; id: string }
  | { kind: 'category'; id: string };

const PAGES = ['lights', 'climate', 'blinds', 'media', 'security', 'power', 'switches', 'sensors', 'scenes', 'server'];
/** What a page is called on screen, or was called once, in an address typed by hand or on a card. */
const ALSO: Record<string, string> = { energy: 'power', system: 'server', covers: 'blinds', fans: 'climate', cameras: 'security' };

/** `category/lights`, `room/<id>`, `home`. */
function parseRoute(path: string): Route {
  const [kind, id] = path.replace(/^\/+/, '').split('/');
  const page = ALSO[id] ?? id;
  if (kind === 'category' && PAGES.includes(page)) return { kind: 'category', id: page };
  if (kind === 'room' && id) return { kind: 'room', id };
  return { kind: 'home' };
}

/** An address for a page, without the `#/`. */
export const pathOf = (r: Route): string => (r.kind === 'home' ? '' : `${r.kind}/${r.id}`);

// The hash, not the path: Home Assistant's own router reads the path.
const readPath = (): string => location.hash.replace(/^#\/?/, '');
const SHEET = 'simuiSheet';
const inSheet = () => !!(history.state as Record<string, unknown> | null)?.[SHEET];
const withoutSheet = () => { const { [SHEET]: _, ...rest } = (history.state ?? {}) as Record<string, unknown>; return rest; };

/** Things that open over a page and are not a device. */
export const MORE = 'simui:more', FIND = 'simui:find', ARRANGE = 'simui:arrange', EDIT = 'simui:edit';

/** How far down the page that is opening will start. Then all of it has to be there at once. */
export const landing = { y: 0 };

/** Things to go to and to open. They never change, so nothing is drawn again for them. */
export interface Navigation {
  goHome: () => void;
  openRoom: (id: string) => void;
  openCategory: (id: string) => void;
  /** Used by a tile's `navigate` action. */
  navigate: (path: string) => void;
  openSheet: (entityId: string) => void;
  /** Close what is open, or only `one` if it is that. */
  closeSheet: (one?: unknown) => void;
  /** Home, at its top, with nothing open: a tablet that nobody touches. */
  startOver: () => void;
}

/** Where you are. Not in a React context: a tap would then reach every page that waits to be opened. */
export interface Place {
  subscribe: (l: () => void) => () => void;
  route: () => Route;
  sheet: () => string | null;
}

export function makeNavigation(onLeave: () => void): { place: Place; go: Navigation; land: () => void; start: () => () => void } {
  let route = parseRoute(readPath());
  let sheet: string | null = null;
  /** Our own `history.back()` is on its way. */
  let closing = false;
  let to: number | null = null;
  let toTop = false;
  const places = new Map<string, number>();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());

  const show = (id: string | null) => { if (id !== sheet) { sheet = id; tell(); } };
  const move = (r: Route, back: boolean) => {
    const [from, next] = [pathOf(route), pathOf(r)];
    places.set(from, window.scrollY);
    // Home is where people come back to, by any button. Home on Home goes to its top.
    to = from !== next && (back || r.kind === 'home') ? places.get(next) ?? 0 : 0;
    landing.y = to;
    if (from === next) { window.scrollTo?.(0, 0); return; }
    route = r;
    tell();
  };
  const goTo = (r: Route) => {
    onLeave();
    const next = `#/${pathOf(r)}`;
    const same = pathOf(r) === pathOf(route);
    if (sheet && inSheet()) {
      // The page takes the sheet's place in the history: Back skips the sheet.
      if (same) history.back(); else history.replaceState(withoutSheet(), '', next);
      show(null);
      move(r, false);
      return;
    }
    show(null);
    move(r, false);
    // While our own step back is on its way, `heard` writes the address.
    // Not `location.hash = `: the browser then looks for that name on the page, which lays all of it out.
    if (!same && !closing) history.pushState(null, '', next);
  };
  const closeSheet = (one?: unknown) => {
    if (!sheet || (typeof one === 'string' && one !== sheet)) return;
    show(null);
    if (inSheet() && !closing) { closing = true; history.back(); }
  };
  const openSheet = (id: string) => {
    const first = !sheet;
    show(id);
    if (first && !closing) history.pushState({ ...(history.state ?? {}), [SHEET]: true }, '');
  };
  const startOver = () => {
    places.clear();
    if (route.kind !== 'home') goTo({ kind: 'home' });
    else if (sheet) { toTop = true; closeSheet(); } else window.scrollTo?.(0, 0);
  };
  /** Back, Forward, or an address typed by hand. */
  const heard = () => {
    if (closing) {
      closing = false;
      // The browser puts back the height the page had, right after this.
      if (toTop) { toTop = false; window.setTimeout(() => window.scrollTo?.(0, 0), 60); }
      // Another sheet was opened before our step back arrived.
      if (sheet) history.pushState({ ...withoutSheet(), [SHEET]: true }, '');
      // Or another page was: it goes where the sheet was, so Back finds the page the sheet was on.
      else if (readPath() !== pathOf(route)) history.pushState(withoutSheet(), '', `#/${pathOf(route)}`);
      return;
    }
    if (sheet && !inSheet()) show(null);
    // Forward, into a sheet that is long gone: that step is just the page now.
    if (!sheet && inSheet()) history.replaceState(withoutSheet(), '');
    const r = parseRoute(readPath());
    if (pathOf(r) !== pathOf(route)) { onLeave(); move(r, true); }
  };

  return {
    place: {
      subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
      route: () => route,
      sheet: () => sheet,
    },
    go: {
      startOver,
      goHome: () => goTo({ kind: 'home' }),
      openRoom: (id) => goTo({ kind: 'room', id }),
      openCategory: (id) => goTo({ kind: 'category', id }),
      navigate: (path) => goTo(parseRoute(path)),
      openSheet,
      closeSheet,
    },
    /** After the new page is laid out, and before it is painted. */
    land: () => {
      if (to === null) return;
      window.scrollTo?.(0, to);
      to = null;
    },
    start: () => {
      // Reloaded with a sheet open: the sheet is gone, so its step means nothing.
      if (inSheet()) history.replaceState(withoutSheet(), '');
      window.addEventListener('popstate', heard);
      window.addEventListener('hashchange', heard);
      return () => { window.removeEventListener('popstate', heard); window.removeEventListener('hashchange', heard); };
    },
  };
}
