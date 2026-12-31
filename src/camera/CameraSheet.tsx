import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, Play, VideoOff, Volume2, VolumeX } from 'lucide-react';
import { useAggregate, useHassSource } from '../hass/context';
import { useOverlayRoot } from '../components/OverlayRoot';
import { HomeActionsProvider, type HomeActions } from '../home/homeContext';
import type { Line } from '../home/model';
import { LineRow } from '../home/rows';
import { CameraPicture, useGoneSince, useStill } from './CameraPicture';
import type { CameraInfo } from './list';
import { useCameraLive } from './useCameraLive';
import { useFullscreen } from './useFullscreen';
import { GRACE, noticed, noticedText, span, useTimed } from './words';

/** True once `on` has lasted `ms`: a quick start should not flash a message. */
function useLate(on: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return setLate(false);
    const t = window.setTimeout(() => setLate(true), ms);
    return () => window.clearTimeout(t);
  }, [on, ms]);
  return late;
}

/** Shows the controls on any movement, and hides them again after three seconds. */
function useAwake(on: boolean) {
  const [awake, setAwake] = useState(true);
  const timer = useRef<number>(undefined);
  const wake = () => {
    window.clearTimeout(timer.current);
    setAwake(true);
    if (on) timer.current = window.setTimeout(() => setAwake(false), 3000);
  };
  useEffect(() => { wake(); return () => window.clearTimeout(timer.current); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return [awake || !on, wake] as const;
}

/**
 * The live view. Goes inside `<Sheet className="is-camera" title={cam.name}>`, which brings
 * the close button and the name for screen readers.
 */
export function CameraSheet({ cam, cameras, onPick, onLine, onClose }: {
  cam: CameraInfo;
  /** Every camera, for the row underneath. */
  cameras: CameraInfo[];
  onPick: (id: string) => void;
  /** Details of the lock that is shown here. */
  onLine: (line: Line) => void;
  onClose: () => void;
}) {
  const source = useHassSource();
  const overlay = useOverlayRoot();
  const stage = useRef<HTMLDivElement>(null);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => setStageEl(stage.current), []);

  const since = useGoneSince(cam.id);
  const { picture, off } = useStill(cam.id, stage, true);
  const live = useCameraLive(cam.id, !since);
  const { full, filling, enter, exit } = useFullscreen(stageEl, live.player);
  const [awake, wake] = useAwake(full);
  const { phase } = live;
  const waiting = useLate(!since && (phase === 'connecting' || phase === 'reconnecting'), 600);
  const playing = phase === 'live';
  const ratio = picture?.ratio ?? live.ratio;

  const raw = useAggregate((s) => noticed(cam, s), [cam.id, ...cam.ring, ...cam.motion]);
  const text = useTimed((now) => {
    if (since) return since > 1 && now - since > GRACE ? `Offline for ${span(now - since)}` : 'Reconnecting…';
    const moved = noticedText(raw, now);
    if (playing) return moved ? `Live. ${moved}` : 'Live';
    if (phase === 'blocked') return 'Ready to play';
    const age = picture ? `picture from ${span(now - picture.at)} ago` : '';
    if (phase === 'failed') return off ? 'This camera is switched off.' : `Live view isn't working.${age ? ` Showing a ${age}.` : ''}`;
    if (phase === 'idle') return 'Sample picture';
    if (waiting) return phase === 'reconnecting' ? 'Reconnecting…' : 'Connecting…';
    return moved || cam.room || '';
  });

  const actions = useMemo<HomeActions>(() => ({ open: onLine, menu: () => {}, goPower: () => {} }), [onLine]);
  const openInHa = () => {
    // Home Assistant's own dialog opens below our sheet, so ours goes first. Closing is a step back in the
    // history. Their dialog adds one of its own, and has to wait for ours or it is the one that closes.
    const at = overlay;
    let sent = false;
    const send = () => { if (sent) return; sent = true; at?.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: cam.id }, bubbles: true, composed: true })); };
    window.addEventListener('popstate', () => window.setTimeout(send), { once: true });
    window.setTimeout(send, 400);
    onClose();
  };

  const sound = playing && live.hasAudio && (
    <button type="button" className="sh-rb" aria-label="Sound" aria-pressed={!live.muted} onClick={live.toggleSound}>
      {live.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
    </button>
  );

  return (
    <>
      <div
        ref={stage}
        className={`sh-stage${filling ? ' is-fill' : ''}${full ? ' is-full' : ''}${since ? ' is-gone' : ''}${awake ? '' : ' is-idle'}`}
        style={{ '--ratio': ratio ? Math.min(16 / 9, Math.max(3 / 4, ratio)) : undefined } as React.CSSProperties}
        onPointerMove={full ? wake : undefined}
        onPointerDown={full ? wake : undefined}
        onFocus={full ? wake : undefined}
      >
        {picture && <img src={picture.url} alt="" draggable={false} />}
        <div ref={live.hostRef} className="sh-feed" />
        {(since || phase === 'failed') && !picture && <VideoOff className="sh-camwait" size={30} strokeWidth={1.5} aria-hidden />}
        {waiting && <i className="sh-wait" aria-hidden />}
        {phase === 'blocked' && <button type="button" className="sh-play" aria-label="Play" onClick={live.resume}><Play size={26} fill="currentColor" /></button>}
        {full && (
          <div className="sh-over">
            <Label cam={cam} text={text} live={playing} />
            {sound}
            <button type="button" className="sh-rb" autoFocus aria-label="Leave full screen" onClick={exit}><Minimize2 size={18} /></button>
          </div>
        )}
      </div>
      <div className="sh sh-live" inert={full}>
        <div className="sh-livebar">
          <Label cam={cam} text={text} live={playing} />
          {sound}
          {source.connection && <button type="button" className="sh-rb" aria-label="Open in Home Assistant" title="Open in Home Assistant" onClick={openInHa}><ExternalLink size={17} /></button>}
          {!since && <button type="button" className="sh-rb" aria-label="Full screen" onClick={enter}><Maximize2 size={17} /></button>}
        </div>
        {phase === 'failed' && !since && <button type="button" className="sh-pill" onClick={live.retry}>Try again</button>}
        {cam.locks.length > 0 && (
          <HomeActionsProvider value={actions}>{cam.locks.map((l) => <LineRow key={l.key} line={l} />)}</HomeActionsProvider>
        )}
        <Film cam={cam} cameras={cameras} onPick={onPick} />
      </div>
    </>
  );
}

function Label({ cam, text, live }: { cam: CameraInfo; text: string; live: boolean }) {
  return (
    <div className="sh-livename">
      <b>{cam.name}</b>
      <span role="status" className={live ? 'is-live' : undefined}>{text}</span>
    </div>
  );
}

function Film({ cam, cameras, onPick }: { cam: CameraInfo; cameras: CameraInfo[]; onPick: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const alive = useAggregate((s) => cameras.map((c) => (s[c.id] && s[c.id].state !== 'unavailable' ? 1 : 0)).join(''), cameras.map((c) => c.id));
  const shown = cameras.filter((c, i) => alive[i] === '1' || c.id === cam.id);
  useEffect(() => { // start with the chosen one in view
    const el = ref.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.clientWidth) / 2;
  }, []);
  if (shown.length < 2) return null;
  return (
    <div ref={ref} className="sh-film" role="group" aria-label="Other cameras">
      {shown.map((c) => <CameraPicture key={c.id} cam={c} label="none" front chosen={c.id === cam.id} onOpen={() => onPick(c.id)} />)}
    </div>
  );
}
