import { useEffect, useState, type CSSProperties } from 'react';
import { Pause, Play, SkipForward, Speaker, Tv } from 'lucide-react';
import type { HassEntity } from '../types';
import { prettyState, supportsFeature } from '../util';
import type { Line } from './model';
import { Disc, Row, Toggle } from './Row';
import { useLineCall } from './useLine';

const FEAT = { PAUSE: 1, NEXT: 32, ON: 128, OFF: 256, PLAY: 16384 };

export function MediaRow({ line, e, small }: { line: Line; e: HassEntity; small?: boolean }) {
  const call = useLineCall(line.ids);
  const [broken, setBroken] = useState<string | null>(null);
  const a = e.attributes;
  const playing = e.state === 'playing' || e.state === 'buffering';
  const title = a.media_title as string | undefined;
  const loaded = !!title && (playing || e.state === 'paused');
  const tv = a.device_class === 'tv' || /\btv\b|monitor|projector/i.test(line.name);
  const pic = a.entity_picture as string | undefined;
  const canPlay = supportsFeature(e, FEAT.PLAY) || supportsFeature(e, FEAT.PAUSE);
  const playPause = () => call('media_player', 'media_play_pause');
  const pauseIcon = playing ? <Pause size={17} fill="currentColor" strokeWidth={0} /> : <Play size={17} fill="currentColor" strokeWidth={0} />;

  if (loaded) {
    return (
      <Row
        line={line}
        name={title}
        className="is-media"
        state={String(a.media_artist ?? a.media_series_title ?? a.app_name ?? line.name)}
        lead={small
          ? <button type="button" className="sh-disc" disabled={!canPlay} aria-label={`${playing ? 'Pause' : 'Play'} ${line.name}`} onClick={playPause}>{pauseIcon}</button>
          : pic && broken !== pic
            ? <img className="sh-art" src={pic} alt="" onError={() => setBroken(pic)} />
            : <Disc on={false} label="">{tv ? <Tv size={19} /> : <Speaker size={19} />}</Disc>}
        control={small ? null : (
          <div className="sh-pair">
            {canPlay && <button type="button" className="sh-rb" aria-label={`${playing ? 'Pause' : 'Play'} ${line.name}`} onClick={playPause}>{pauseIcon}</button>}
            {supportsFeature(e, FEAT.NEXT) && (
              <button type="button" className="sh-rb" aria-label={`Next on ${line.name}`} onClick={() => call('media_player', 'media_next_track')}>
                <SkipForward size={16} fill="currentColor" />
              </button>
            )}
          </div>
        )}
        below={<Progress e={e} playing={playing} />}
      />
    );
  }

  const off = e.state === 'off' || e.state === 'standby';
  const power = supportsFeature(e, FEAT.ON) && supportsFeature(e, FEAT.OFF);
  const flip = () => call('media_player', off ? 'turn_on' : 'turn_off');
  if (tv || off) {
    return (
      <Row
        line={line}
        className={off ? '' : 'is-lit is-plain'}
        lead={<Disc on={!off} label={`${line.name} on or off`} onToggle={power ? flip : undefined}>{tv ? <Tv size={19} /> : <Speaker size={19} />}</Disc>}
        state={off ? 'Off' : String(a.source ?? a.app_name ?? 'On')}
        control={power && !small ? <Toggle on={!off} label={line.name} onToggle={flip} /> : null}
      />
    );
  }
  // A quiet speaker: one button that carries on with whatever played last.
  return (
    <Row
      line={line}
      className="is-media"
      lead={canPlay
        ? <button type="button" className="sh-disc" aria-label={`${playing ? 'Pause' : 'Play'} ${line.name}`} onClick={playPause}>{pauseIcon}</button>
        : <Disc on={false} label=""><Speaker size={19} /></Disc>}
      state={playing ? 'Playing' : e.state === 'idle' || e.state === 'on' ? 'Quiet' : prettyState(e.state)}
    />
  );
}

/** A tape measure along the card: one tick is a slice of the song. */
function Progress({ e, playing }: { e: HassEntity; playing: boolean }) {
  const total = Number(e.attributes.media_duration);
  const at = Number(e.attributes.media_position);
  const stamp = Date.parse(String(e.attributes.media_position_updated_at ?? ''));
  const [, tick] = useState(0);
  useEffect(() => {
    if (!playing || !total) return;
    const t = window.setInterval(() => { if (!document.hidden) tick((n) => n + 1); }, 1000);
    return () => window.clearInterval(t);
  }, [playing, total]);
  if (!total || !Number.isFinite(at)) return null;
  const now = at + (playing && Number.isFinite(stamp) ? (Date.now() - stamp) / 1000 : 0);
  const p = Math.min(1, Math.max(0, now / total));
  return <span className="sh-ticks" style={{ '--p': p } as CSSProperties} aria-hidden><i /></span>;
}
