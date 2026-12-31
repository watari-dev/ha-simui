// Pages are made before anybody asks for them, while nothing else is going on, and wait out of
// sight with their layout done. Opening one only shows it: that is why a tap is answered at once.
//
// A page that waits is held: it hears nothing from Home Assistant or from the settings, and nothing
// it draws may ask for the address (`useRoute`), or every tap would reach every page. When it opens
// it hears what changed, before it is painted. A page that was left is made again a moment later, so
// an open menu or a chosen floor does not wait for the next visit.

import {
  Suspense, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { FeedProvider, feedGate, useHassSource } from '../hass/context';
import { gateTo } from '../hold';
import { inTurn, whenIdle } from '../inTurn';
import { useFrame } from '../home/frameContext';
import { useKiosk } from './kioskMode';
import { pathOf, type Route } from './navigation';
import { PageProvider, type PageOf } from './page';
import { DashboardStore, useDashboardStore, useLanding, useRoute } from './store';

interface Kept { key: string; route: Route; n: number; of: unknown; used: boolean }

/** Nobody has that many rooms in a hurry, and a page takes some memory. A small tablet gets fewer. */
const MANY = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 3 ? 12 : 48;
/** After somebody did something, before the next page is made. */
const CALM = 700;
/** How often the pages that wait catch up, one at a time, so none has a day of changes to draw. */
const CATCH_UP = 2_000;

/** Making one waits for the parts of the one before it. */
const maker = { waiting: true };

let made = 0;

export function ReadyPages({ soon, of: what, alone, render }: {
  /** The pages to make ready, the likeliest first. */
  soon: Route[];
  /** What pages are made of. Another one means that the waiting ones are out of date. */
  of: unknown;
  /** Only the open page: somebody is changing it, or nothing is known yet. */
  alone: boolean;
  /** The same function for as long as pages stay the same. */
  render: (route: Route) => ReactNode;
}) {
  const here = useRoute();
  const land = useLanding();
  useLayoutEffect(land, [here, land]);
  const key = pathOf(here);
  const [all, setAll] = useState<Kept[]>([]);
  const frame = useFrame();
  const { enabled: kiosk } = useKiosk();
  const waiting = useRef<Waiting>(new Map());

  // A page that waits cannot see that the window got another width. It is made again for the new one.
  const holder = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!holder.current) return;
    let timer = 0;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      window.clearTimeout(timer);
      if (w) timer = window.setTimeout(() => setWidth(w), 400);
    });
    ro.observe(holder.current);
    return () => { window.clearTimeout(timer); ro.disconnect(); };
  }, []);
  const of = useMemo(() => ({}), [what, frame, kiosk, width]); // eslint-disable-line react-hooks/exhaustive-deps

  let pages = all;
  const open = pages.find((p) => p.key === key);
  if (!open || !open.used) {
    pages = open ? pages.map((p) => (p === open ? { ...p, used: true } : p)) : [...pages, { key, route: here, n: ++made, of, used: true }];
    setAll(pages);
  }
  if (alone && pages.length > 1) setAll((pages = pages.filter((p) => p.key === key)));

  // One page at a time: first the ones that are out of date, then the ones that are missing.
  useEffect(() => {
    if (alone || !width) return;
    const next = (list: Kept[]): Kept[] => {
      const old = list.find((p) => p.key !== key && (p.used || p.of !== of));
      if (old) return list.map((p) => (p === old ? { ...p, n: ++made, of, used: false } : p));
      const missing = list.length < MANY && soon.find((r) => !list.some((p) => p.key === pathOf(r)));
      return missing ? [...list, { key: pathOf(missing), route: missing, n: ++made, of, used: false }] : list;
    };
    if (next(all) === all) return;
    let stop = () => {};
    let timer = 0;
    const go = () => {
      stop();
      if (document.hidden) return;
      timer = window.setTimeout(() => { stop = inTurn(() => setAll(next), maker, 1000); }, all.some((p) => p.used && p.key !== key) || all.length < 2 ? CALM : 0);
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => { window.clearTimeout(timer); stop(); document.removeEventListener('visibilitychange', go); };
  }, [all, key, soon, of, alone, width]);

  useEffect(() => {
    let at = 0;
    let stop = () => {};
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      stop();
      stop = whenIdle(() => { const list = [...waiting.current.values()]; if (list.length) list[at++ % list.length](); });
    }, CATCH_UP);
    return () => { window.clearInterval(timer); stop(); };
  }, []);

  return (
    <div className="sh-pages" ref={(el) => { holder.current = el; }}>
      {pages.map((p) => <Page key={p.n} page={p} shown={p.key === key} waiting={waiting.current} render={render} />)}
    </div>
  );
}

/** How each page that waits catches up. */
type Waiting = Map<number, () => void>;

const Page = memo(function Page({ page: { route, n }, shown, waiting, render }: { page: Kept; shown: boolean; waiting: Waiting; render: (route: Route) => ReactNode }) {
  const source = useHassSource();
  const settings = useDashboardStore();
  const el = useRef<HTMLDivElement>(null);
  const laid = useRef(false);
  const [gates] = useState(() => {
    const g = { feed: feedGate(source), settings: gateTo(settings) };
    if (!shown) { g.feed.shut(); g.settings.shut(); }
    const page: PageOf = { route, waiting: !shown, left: 0 };
    return { ...g, page, store: { ...g.settings, set: settings.set } };
  });

  useLayoutEffect(() => {
    const { feed, settings: own, page } = gates;
    page.waiting = !shown;
    if (shown) { laid.current = true; feed.open(); own.open(); return; }
    feed.shut();
    own.shut();
    waiting.set(n, feed.sync);
    // Laid out once, then the browser may leave it alone. It keeps the layout for when the page opens.
    let timer = 0;
    const settle = () => {
      if (page.left) { timer = window.setTimeout(settle, 400); return; }
      laid.current = true;
      el.current?.classList.add('is-laid');
    };
    if (laid.current) settle(); else timer = window.setTimeout(settle, 400);
    return () => { window.clearTimeout(timer); waiting.delete(n); };
  }, [shown, gates, waiting, n]);

  const body = useMemo(() => <ErrorBoundary compact label="This view" resetKey=""><Suspense fallback={null}>{render(route)}</Suspense></ErrorBoundary>, [render, route]);
  // Once laid out, `content-visibility` hides it from screen readers too. A page somebody just left still
  // has the button they pressed, and browsers complain about `aria-hidden` around that.
  return (
    <div ref={el} className={shown ? 'sh-page' : 'sh-page is-waiting'} aria-hidden={shown || laid.current ? undefined : true}>
      <PageProvider value={gates.page}>
        <FeedProvider value={gates.feed}>
          <DashboardStore value={gates.store}>{body}</DashboardStore>
        </FeedProvider>
      </PageProvider>
    </div>
  );
});
