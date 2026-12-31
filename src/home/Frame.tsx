import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Sheet } from '../components/Sheet';
import type { ContextMenuItem } from '../components/ContextMenu';
import { useKioskOptional } from '../dashboard/kioskMode';
import { usePages } from '../dashboard/pageTabs';
import { useDashboard } from '../dashboard/store';
import { ARRANGE, FIND } from '../dashboard/useNavigation';
import { BottomBar } from './BottomBar';
import { Find } from './Find';
import { FrameContext, type FrameState } from './frameContext';
import { isSmall } from './now';
import { RoomList } from './RoomList';
import { useHomeModel } from './useHomeModel';
import './home.css';
import './glance.css';
import './frame.css';

/** The panel's own width decides, not the window's: Home Assistant's sidebar takes a part of it. */
const LIST_FROM = 860;
const BAR_TO = 640;
type Size = 'phone' | 'middle' | 'wide';
const sizeOf = (w: number): Size => (w >= LIST_FROM ? 'wide' : w > BAR_TO ? 'middle' : 'phone');

/** The last answer, so a panel that opens again is right at once. */
let last: Size | null = null;

/** Rooms at the left on a wide screen, a bar at the bottom on a phone, and the page between them. */
export function Frame({ plain, children }: { /** Editing: nothing around the page. */ plain: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(last);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!last) setSize((last = sizeOf(el.clientWidth)));
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setSize((last = sizeOf(e.contentRect.width))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const model = useHomeModel();
  const { enabled: kiosk } = useKioskOptional();
  const small = useMemo(() => !model || isSmall(model), [model]);
  const { top, rest } = usePages(model);
  const pages = useMemo(() => [...top, ...rest], [top, rest]);
  const list = size === 'wide' && !plain && !kiosk && !small;
  const bar = size === 'phone' && !plain && !kiosk && !!model;

  const own = useRef<ContextMenuItem[]>([]);
  const { route, sheetEntityId, openSheet, closeSheet } = useDashboard();
  const find = useCallback(() => openSheet(FIND), [openSheet]);
  const state = useMemo<FrameState>(() => ({ list, bar, own, find }), [list, bar, find]);
  const main = useRef<HTMLElement>(null);
  useReturnHome(kiosk);
  // A page took away the button that opened it. The keyboard goes on from the new page, not from nowhere.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const at = (main.current?.getRootNode() as Document | ShadowRoot | undefined)?.activeElement;
    if (!at || at === document.body) main.current?.focus({ preventScroll: true });
  }, [route, sheetEntityId === ARRANGE]); // eslint-disable-line react-hooks/exhaustive-deps

  // `/` as in many apps. Home Assistant keeps letters and Cmd+K for itself.
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (plain || kiosk || sheetEntityId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const el = e.composedPath()[0] as HTMLElement | undefined;
      if (el?.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return;
      e.preventDefault();
      if (box.current) box.current.focus(); else find();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plain, kiosk, sheetEntityId, find]);

  return (
    <FrameContext.Provider value={state}>
      <div ref={ref} className={`sh-frame${list ? ' has-list' : ''}${bar ? ' has-bar' : ''}`}>
        {list && <button type="button" className="sh-skip" onClick={() => main.current?.focus()}>Skip the list of rooms</button>}
        {list && <RoomList model={model!} pages={pages} input={box} />}
        <main ref={main} tabIndex={-1}>{size && children}</main>
        {bar && <BottomBar model={model!} top={top} rest={rest} own={own} />}
      </div>
      <Sheet open={sheetEntityId === FIND} title="Find" className="is-find" onClose={closeSheet}>
        {model && <div className="sh sh-findsheet"><Find model={model} pages={pages} sheet /></div>}
      </Sheet>
    </FrameContext.Provider>
  );
}

const IDLE = 90_000;
const IDLE_SHEET = 5 * 60_000; // somebody may be watching a camera

/** A tablet on the wall goes back to the top of Home when nobody has touched it for a while. */
function useReturnHome(kiosk: boolean) {
  const { sheetEntityId, startOver } = useDashboard();
  useEffect(() => {
    if (!kiosk) return;
    let timer: number;
    const again = () => { window.clearTimeout(timer); timer = window.setTimeout(startOver, sheetEntityId ? IDLE_SHEET : IDLE); };
    again();
    const heard = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    heard.forEach((n) => window.addEventListener(n, again, { passive: true }));
    return () => { window.clearTimeout(timer); heard.forEach((n) => window.removeEventListener(n, again)); };
  }, [kiosk, sheetEntityId, startOver]);
}
