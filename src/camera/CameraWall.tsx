import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAggregate } from '../hass/context';
import { Row } from '../home/Row';
import { countWord } from '../home/names';
import { CameraPicture, useGoneSince } from './CameraPicture';
import type { CameraInfo } from './list';
import { GRACE, isNow, noticed, span, useTimed } from './words';

type Open = (id: string) => void;
type Menu = (x: number, y: number, id: string) => void;

/** Cameras worth a picture, and the ones out of reach for more than a minute. */
function useSplit(cams: CameraInfo[]): [on: CameraInfo[], off: CameraInfo[]] {
  const ids = useMemo(() => cams.map((c) => c.id), [cams]);
  const since = useAggregate((s) => ids.map((id) => (!s[id] ? -1 : s[id].state === 'unavailable' ? Date.parse(s[id].last_changed) : 0)).join(), ids);
  const marks = useTimed((now) => since.split(',').map((t) => (+t < 0 ? 'x' : +t && now - +t > GRACE ? 'o' : 'a')).join(''));
  return useMemo(() => [cams.filter((_, i) => marks[i] === 'a'), cams.filter((_, i) => marks[i] === 'o')], [cams, marks]);
}

const STRIP = 8; // as many as anyone will swipe through

/** The last answer, so a strip that opens again is right at once. */
let lastFit = 0;

/** How many 360 px tiles fit; the same sum as the room columns below it. */
function useFit() {
  const ref = useRef<HTMLElement>(null);
  const [fit, setFit] = useState(lastFit);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (width: number) => { const n = Math.floor((width + 16) / 376); if (width) setFit((lastFit = n < 2 ? STRIP : Math.min(4, n))); };
    if (!lastFit) measure(el.clientWidth);
    const ro = new ResizeObserver(([e]) => measure(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, fit] as const;
}

/**
 * The ones that get a place: doorbells, then where something moves, then the usual order.
 * A camera already on show keeps its place, so nothing slides away under a finger.
 */
function useRow(cams: CameraInfo[], fit: number): CameraInfo[] {
  const ids = useMemo(() => cams.flatMap((c) => [c.id, ...c.motion, ...c.ring]), [cams]);
  const moving = useAggregate((s) => cams.map((c) => (isNow(noticed(c, s)) ? 1 : 0)).join(''), ids);
  const kept = useRef<{ key: string; row: CameraInfo[] }>({ key: '', row: [] });
  return useMemo(() => {
    const key = `${fit} ${cams.map((c) => c.id).join()}`;
    const rank = (c: CameraInfo) => (c.doorbell ? 0 : moving[cams.indexOf(c)] === '1' ? 1 : 2);
    const best = [...cams].sort((a, b) => rank(a) - rank(b)).slice(0, fit);
    const was = kept.current;
    let row = best;
    if (was.key === key) {
      row = [...was.row];
      for (const c of best.filter((x) => rank(x) < 2 && !row.includes(x))) {
        const spare = row.filter((x) => rank(x) === 2).pop();
        if (spare) row[row.indexOf(spare)] = c;
      }
    }
    kept.current = { key, row };
    return row;
  }, [cams, fit, moving]);
}

/** Home: one row of cameras, sideways on a phone. */
export function CameraStrip(props: StripProps) {
  const shown = useMemo(() => props.cameras.filter((c) => !c.hidden), [props.cameras]);
  return shown.length ? <Strip {...props} cameras={shown} /> : null;
}

interface StripProps { cameras: CameraInfo[]; onOpen: Open; onAll: () => void; onMenu?: Menu }

function Strip({ cameras, onOpen, onAll, onMenu }: StripProps) {
  const [ref, fit] = useFit();
  const [on, off] = useSplit(cameras);
  const row = useRow(on, fit);
  return (
    <section ref={ref} className="sh-cams" aria-label="Cameras">
      <h3>
        <b>Cameras</b>
        <button type="button" onClick={onAll}>{on.length > row.length ? `All ${on.length} cameras` : 'All cameras'}<ChevronRight size={15} aria-hidden /></button>
      </h3>
      {row.length > 0 && (
        <div className={`sh-camgrid is-row${row.length === 1 ? ' is-one' : ''}`}>
          {row.map((c) => (
            <CameraPicture key={c.id} cam={c} onOpen={() => onOpen(c.id)} onMenu={onMenu && ((x, y) => onMenu(x, y, c.id))} />
          ))}
        </div>
      )}
      {off.length > 0 && <p className="sh-quiet">{offline(off)}</p>}
    </section>
  );
}

const offline = (cams: CameraInfo[]) => {
  const n = cams.map((c) => c.name);
  return n.length > 3 ? `${countWord(n.length)} cameras offline` : `${n.length < 2 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`} offline`;
};

/** Home: one camera, as large as the space that is left. */
export const BigCamera = ({ cam, label, onOpen, onMenu }: { cam: CameraInfo; /** `short`: something else says where it is. */ label?: 'short'; onOpen: () => void; onMenu: (x: number, y: number) => void }) =>
  <CameraPicture key={cam.id} cam={cam} label={label} className="is-big" onOpen={onOpen} onMenu={onMenu} />;

/** Security: every camera. The ones out of reach are lines under the pictures. */
export function CameraWall({ cameras, onOpen, onMenu }: { cameras: CameraInfo[]; onOpen: Open; onMenu?: Menu }) {
  const [on, off] = useSplit(useMemo(() => cameras.filter((c) => !c.second), [cameras]));
  if (!on.length && !off.length) return null;
  return (
    <section className="sh-cams" aria-label="Cameras">
      <h3><b>Cameras</b><span>{on.length || ''}</span></h3>
      {on.length > 0 && (
        <div className="sh-camgrid">
          {on.map((c) => <CameraPicture key={c.id} cam={c} onOpen={() => onOpen(c.id)} onMenu={onMenu && ((x, y) => onMenu(x, y, c.id))} />)}
        </div>
      )}
      {off.length > 0 && <div className="sh-card sh-camoff">{off.map((c) => <OfflineCamera key={c.id} cam={c} onOpen={() => onOpen(c.id)} />)}</div>}
    </section>
  );
}

/**
 * Inside a room card. On Home the one that matters most; on the room's own page all of them,
 * with the ones out of reach as lines.
 */
export function RoomCameras({ cameras, all, onOpen, onMenu }: { cameras: CameraInfo[]; all?: boolean; onOpen: Open; onMenu?: Menu }) {
  const shown = useMemo(() => (all ? cameras : cameras.filter((c) => !c.hidden)), [cameras, all]);
  const [on, off] = useSplit(shown);
  const pick = all ? on : [on.find((c) => c.doorbell) ?? on[0]].filter(Boolean);
  return (
    <>
      {pick.map((c) => (
        <CameraPicture key={c.id} cam={c} label="short" onOpen={() => onOpen(c.id)} onMenu={onMenu && ((x, y) => onMenu(x, y, c.id))} />
      ))}
      {all && off.map((c) => <OfflineCamera key={c.id} cam={c} short onOpen={() => onOpen(c.id)} />)}
    </>
  );
}

function OfflineCamera({ cam, short, onOpen }: { cam: CameraInfo; short?: boolean; onOpen: () => void }) {
  const since = useGoneSince(cam.id);
  const state = useTimed((now) => (since > 1 ? `Offline for ${span(now - since)}` : 'Offline'));
  const line = useMemo(() => ({ key: cam.id, kind: 'camera' as const, name: short ? cam.short : cam.name, ids: [cam.id] }), [cam, short]);
  return <Row line={line} className="is-off" lead={<span className="sh-disc" aria-hidden><i className="sh-dash" /></span>} state={state} onOpen={onOpen} />;
}
