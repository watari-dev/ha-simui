import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play, SkipForward, Speaker, Tv } from 'lucide-react';
import { useAggregate } from '../hass/context';
import type { HassEntity } from '../types';
import { prettyState, supportsFeature } from '../util';
import type { Line } from './model';
import { Disc, Row, Toggle } from './Row';
import { useLineCall } from './useLine';

const LIVE = ['playing', 'buffering', 'paused', 'on', 'idle', 'standby', 'off'];
const rank = (state: string | undefined) => (LIVE.indexOf(state ?? '') + 99) % 99;
/** One speaker can be known to Home Assistant twice: the copy that is doing something. */
export const useBestPlayer = (ids: string[]): string => useAggregate((s) => (ids.length > 1 ? [...ids].sort((a, b) => rank(s[a]?.state) - rank(s[b]?.state)) : ids)[0], ids);

export const FEAT = { PAUSE: 1, PREVIOUS: 16, NEXT: 32, ON: 128, OFF: 256, PLAY: 16384 };

export function MediaRow({ line, e }: { line: Line; e: HassEntity }) {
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
  const play = canPlay && (
    <button type="button" className="sh-rb" aria-label={`${playing ? 'Pause' : 'Play'} ${line.name}`} onClick={playPause}>
      {playing ? <Pause size={17} fill="currentColor" strokeWidth={0} /> : <Play size={17} fill="currentColor" strokeWidth={0} />}
    </button>
  );
  const Icon = tv ? Tv : Speaker;

  if (loaded) {
    return (
      <Row
        line={line}
        // The speaker keeps its name: with two of them playing, a song alone does not say which is which.
        state={/^tv$/i.test(title!) ? 'Sound from the TV' : [title, a.media_artist ?? a.media_series_title].filter(Boolean).join(', ')}
        lead={pic && broken !== pic
          ? <img className="sh-art" src={pic} alt="" onError={() => setBroken(pic)} />
          : <Disc on={false} label=""><Icon size={19} /></Disc>}
        control={(
          <div className="sh-pair">
            {play}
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
        lead={<Disc on={!off} label={`${line.name} on or off`} onToggle={power ? flip : undefined}><Icon size={19} /></Disc>}
        state={off ? 'Off' : String(a.source ?? a.app_name ?? 'On')}
        control={power ? <Toggle on={!off} label={line.name} onToggle={flip} /> : null}
      />
    );
  }
  // A silent speaker: one button that carries on with whatever played last.
  return (
    <Row
      line={line}
      lead={<Disc on={false} label=""><Icon size={19} /></Disc>}
      state={playing ? 'Playing' : e.state === 'idle' || e.state === 'on' ? 'Not playing' : prettyState(e.state)}
      control={play || null}
    />
  );
}

/** A tape measure along the card: one tick is a slice of the song. */
export function Progress({ e, playing }: { e: HassEntity; playing: boolean }) {
  const total = Number(e.attributes.media_duration);
  const at = Number(e.attributes.media_position);
  const stamp = Date.parse(String(e.attributes.media_position_updated_at ?? ''));
  const [, tick] = useState(0);
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!playing || !total) return;
    // A page that waits out of sight has nobody to show the time to.
    const t = window.setInterval(() => { if (!document.hidden && !el.current?.closest('.is-waiting')) tick((n) => n + 1); }, 1000);
    return () => window.clearInterval(t);
  }, [playing, total]);
  if (!total || !Number.isFinite(at)) return null;
  const now = at + (playing && Number.isFinite(stamp) ? (Date.now() - stamp) / 1000 : 0);
  const p = Math.min(1, Math.max(0, now / total));
  return <span ref={el} className="sh-ticks" style={{ '--p': p } as CSSProperties} aria-hidden><i /></span>;
}
