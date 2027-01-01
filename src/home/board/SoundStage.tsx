import { useMemo, useState } from 'react';
import { Pause, Play, Power, SkipBack, SkipForward, Speaker, Tv } from 'lucide-react';
import { useEntity } from '../../hass/context';
import { prettyState, supportsFeature } from '../../util';
import { useHomeActions } from '../homeContext';
import { FEAT, Progress, useBestPlayer } from '../MediaRow';
import type { Placed } from '../now';
import { isDead, saysWhere } from '../status';
import { useHold, useLineCall } from '../useLine';

/** What plays, large: the cover, the song, and the three buttons. On a phone the cover is the card. */
export function SoundStage({ p, as }: { p: Placed; as: 'card' | 'square' | 'wide' }) {
  const { line, room } = p;
  const id = useBestPlayer(line.ids);
  const e = useEntity(id);
  const call = useLineCall(useMemo(() => [id], [id]));
  const { open, menu } = useHomeActions();
  const hold = useHold((x, y) => menu(x, y, line));
  const [broken, setBroken] = useState<string | null>(null);
  if (!e) return null;

  const a = e.attributes;
  const gone = isDead(e);
  const playing = e.state === 'playing' || e.state === 'buffering';
  const loaded = !!a.media_title && (playing || e.state === 'paused');
  const tv = a.device_class === 'tv' || /\btv\b|monitor|projector/i.test(line.name);
  const pic = loaded ? (a.entity_picture as string | undefined) : undefined;
  const art = pic && broken !== pic ? pic : undefined;
  const Icon = tv ? Tv : Speaker;
  const off = e.state === 'off' || e.state === 'standby';
  const place = room && !saysWhere(line.name, room.name) ? room.name : '';
  const speaker = place && /^(speakers?|music|sonos|(media )?player)$/i.test(line.name) ? place : [place, line.name].filter(Boolean).join(' · ');
  const title = !loaded ? line.name : /^tv$/i.test(String(a.media_title)) ? 'Sound from the TV' : String(a.media_title);
  const by = loaded ? String(a.media_artist ?? a.media_series_title ?? a.app_name ?? '') : '';
  const state = gone ? 'Offline' : off ? 'Off' : playing ? 'Playing' : tv ? String(a.source ?? a.app_name ?? 'On') : e.state === 'idle' || e.state === 'on' ? 'Not playing' : prettyState(e.state);
  const can = (bit: number) => !gone && supportsFeature(e, bit);
  const skip = (word: string, service: string, bit: number, icon: React.ReactNode) => loaded && can(bit) && (
    <button type="button" className="sh-rb" aria-label={`${word} on ${line.name}`} onClick={() => call('media_player', service)}>{icon}</button>
  );
  const main = (can(FEAT.PLAY) || can(FEAT.PAUSE)) && !off ? (
    <button type="button" className="sh-rb is-main" aria-label={`${playing ? 'Pause' : 'Play'} ${line.name}`} onClick={() => call('media_player', 'media_play_pause')}>
      {playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} />}
    </button>
  ) : can(FEAT.ON) && can(FEAT.OFF) ? (
    <button type="button" className="sh-rb is-main" aria-pressed={!off} aria-label={`${line.name} on or off`} onClick={() => call('media_player', off ? 'turn_on' : 'turn_off')}><Power size={20} strokeWidth={2.2} /></button>
  ) : null;

  return (
    <section className={`sh-big sh-sound is-${as}${art ? ' has-art' : ''}${loaded ? '' : ' is-quiet'}`} aria-label={speaker} {...hold.handlers}>
      <button type="button" className="sh-song" onClick={() => open(line)}>
        {art ? <img src={art} alt="" draggable={false} onError={() => setBroken(art)} /> : <i><Icon size={as === 'card' ? 34 : 26} strokeWidth={1.7} aria-hidden /></i>}
        <span>
          <b>{title}</b>
          {by && <small>{by}</small>}
          <small>{loaded ? speaker : [place, state].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
      {loaded && as !== 'square' && <Progress e={e} playing={playing} />}
      <div className="sh-keys">
        {as !== 'square' && skip('Previous', 'media_previous_track', FEAT.PREVIOUS, <SkipBack size={18} fill="currentColor" />)}
        {main}
        {as !== 'square' && skip('Next', 'media_next_track', FEAT.NEXT, <SkipForward size={18} fill="currentColor" />)}
      </div>
    </section>
  );
}
