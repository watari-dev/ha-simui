import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { Camera } from 'lucide-react';
import { useAggregate, useHassSource } from '../hass/context';
import { useHold } from '../home/useLine';
import type { CameraInfo } from './list';
import { stillsOf, type Picture, type View } from './still';
import { FRESH, GRACE, isNow, noticed, noticedText, span, useTimed } from './words';

/** The newest still of a camera, kept fresh while `ref` is on screen. */
export function useStill(id: string, ref: RefObject<Element | null>, front = false): { picture?: Picture; off: boolean } {
  const stills = stillsOf(useHassSource());
  const subscribe = useCallback((f: () => void) => stills.subscribe(id, f), [stills, id]);
  const picture = useSyncExternalStore(subscribe, () => stills.picture(id));
  const off = useSyncExternalStore(subscribe, () => stills.isOff(id));
  useEffect(() => {
    if (!ref.current) return;
    const view: View = { el: ref.current, seen: false, front };
    const stop = stills.watch(id, view);
    const io = new IntersectionObserver((all) => {
      const seen = all[all.length - 1].isIntersecting;
      if (seen === view.seen) return;
      view.seen = seen;
      stills.pump();
    }, { rootMargin: '80px' });
    io.observe(ref.current);
    return () => { io.disconnect(); stop(); };
  }, [stills, id, front]); // eslint-disable-line react-hooks/exhaustive-deps
  return { picture, off };
}

/** Since when a camera is out of reach, or 0. */
export function useGoneSince(id: string): number {
  return useAggregate((s) => (s[id] && s[id].state !== 'unavailable' ? 0 : Date.parse(s[id]?.last_changed ?? '') || 1), [id]);
}

/** A camera as a picture with its name on it. */
export function CameraPicture({ cam, label = 'name', front, className = '', chosen, onOpen, onMenu }: {
  cam: CameraInfo;
  /** `short` inside its own room, `none` for a thumbnail. */
  label?: 'name' | 'short' | 'none';
  front?: boolean;
  className?: string;
  /** For a row of thumbnails: whether this is the one shown large. */
  chosen?: boolean;
  onOpen?: () => void;
  onMenu?: (x: number, y: number) => void;
}) {
  const ref = useRef<HTMLButtonElement & HTMLDivElement>(null);
  const stills = stillsOf(useHassSource());
  const { picture, off } = useStill(cam.id, ref, front);
  const since = useGoneSince(cam.id);
  const gone = since > 0;
  // It came back. Not at the start: many pages that wait have the same camera, and it would ask for each.
  const was = useRef(gone);
  useEffect(() => {
    if (was.current && !gone) stills.refresh(cam.id);
    was.current = gone;
  }, [gone, cam.id, stills]);
  const hold = useHold((x, y) => onMenu?.(x, y));

  const name = label === 'short' ? cam.short : cam.name;
  const body: ReactNode = (
    <>
      {picture ? <img src={picture.url} alt="" draggable={false} /> : <Camera className="sh-camwait" size={22} strokeWidth={1.75} aria-hidden />}
      {label !== 'none' && (
        <span className="sh-camcap">
          <b>{name}</b>
          <Caption cam={cam} picture={picture} since={since} off={off} room={label === 'name' ? cam.room : null} />
        </span>
      )}
    </>
  );
  const cls = `sh-cam${gone ? ' is-gone' : ''} ${className}`;
  if (!onOpen) return <div ref={ref} className={cls}>{body}</div>;
  return (
    <button
      ref={ref}
      type="button"
      className={cls}
      aria-label={label === 'none' ? cam.name : undefined}
      aria-pressed={chosen}
      {...(onMenu ? hold.handlers : {})}
      onClick={onOpen}
    >
      {body}
    </button>
  );
}

/** Movement first, then how old the picture is, then where it is. */
function Caption({ cam, picture, since, off, room }: { cam: CameraInfo; picture?: Picture; since: number; off: boolean; room: string | null }) {
  const raw = useAggregate((s) => noticed(cam, s), [cam.id, ...cam.ring, ...cam.motion]);
  const place = room && room.toLowerCase() !== cam.name.toLowerCase() ? room : '';
  const text = useTimed((now) => {
    if (since) return now - since < GRACE ? 'Reconnecting' : since > 1 ? `Offline for ${span(now - since)}` : 'Offline';
    const age = picture ? now - picture.at : 0;
    return noticedText(raw, now) || (off ? 'Camera is off' : age > FRESH ? `Picture from ${span(age)} ago` : place);
  });
  const moving = !since && isNow(raw);
  return text ? <span className={moving ? 'is-motion' : undefined}>{text}</span> : null;
}
