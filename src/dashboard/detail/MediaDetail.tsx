import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, Power, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Speaker, Square, Tv, Volume1, Volume2, VolumeX } from 'lucide-react';
import type { HassEntity } from '../../types';
import { useEntityKeys, useHassSource, useAggregate } from '../../hass/context';
import { byText, friendly, prettyState } from '../../util';
import { useAct } from '../../components/useAct';
import { fetchRawRegistry } from '../areas';
import { Rail, Track } from '../../home/Rail';
import { Body, Headline, Line, Pick, Slider, Switch, optionsOf } from './parts';
import { can, isGone, stateWords } from './words';

const FEAT = {
  PAUSE: 1, SEEK: 2, VOLUME: 4, MUTE: 8, PREV: 16, NEXT: 32, ON: 128, OFF: 256, VOLUME_STEP: 1024, SOURCE: 2048, STOP: 4096, PLAY: 16384, SHUFFLE: 32768,
  SOUND_MODE: 65536, REPEAT: 262144, GROUP: 524288,
};
const OMIT = [
  'media_title', 'media_artist', 'media_album_name', 'media_series_title', 'media_duration', 'media_position', 'media_position_updated_at', 'media_content_id',
  'volume_level', 'is_volume_muted', 'volume_step', 'source', 'source_list', 'sound_mode', 'sound_mode_list', 'shuffle', 'repeat', 'group_members', 'app_id',
];

export function MediaDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const a = e.attributes;
  const playing = e.state === 'playing' || e.state === 'buffering';
  const off = e.state === 'off' || e.state === 'standby';
  const loaded = !!a.media_title && (playing || e.state === 'paused');
  const muted = a.is_volume_muted === true;
  const volume = a.volume_level == null ? null : Math.round(Number(a.volume_level) * 100);
  const power = can(e, off ? FEAT.ON : FEAT.OFF);
  const pause = can(e, FEAT.PAUSE);
  const middle = playing ? (pause ? 'pause' : can(e, FEAT.STOP) ? 'stop' : null) : can(e, FEAT.PLAY) ? 'play' : null;
  const press = (service: string, data?: Record<string, unknown>) => () => void act(`media_player.${service}`, data);
  const flip = (v: boolean) => act(v ? 'media_player.turn_on' : 'media_player.turn_off');
  // Turning a muted speaker up means that somebody wants to hear it.
  const loud = (v: number) => {
    if (muted && v > 0) void act('media_player.volume_mute', { is_volume_muted: false });
    return act('media_player.volume_set', { volume_level: v / 100 });
  };

  return (
    <Body e={e} problem={problem} more={{ omit: OMIT }}>
      {loaded && !isGone(e)
        ? <NowPlaying e={e} playing={playing} />
        : <Headline e={e} control={power && <Switch on={!off} label="On or off" onSet={flip} />} />}
      {!isGone(e) && (
        <>
          {loaded && <Progress e={e} playing={playing} onSeek={can(e, FEAT.SEEK) ? (s) => act('media_player.media_seek', { seek_position: s }) : undefined} />}
          {!off && (middle || can(e, FEAT.PREV) || can(e, FEAT.NEXT)) && (
            <div className="sd-transport">
              {can(e, FEAT.SHUFFLE) && (
                <button type="button" className="sh-rb" aria-label="Shuffle" aria-pressed={a.shuffle === true} onClick={press('shuffle_set', { shuffle: a.shuffle !== true })}><Shuffle size={17} /></button>
              )}
              {can(e, FEAT.PREV) && <button type="button" className="sh-rb" aria-label="Previous" onClick={press('media_previous_track')}><SkipBack size={18} fill="currentColor" /></button>}
              {middle && (
                <button type="button" className="sh-rb is-main" aria-label={middle === 'play' ? 'Play' : middle === 'pause' ? 'Pause' : 'Stop'} onClick={press(`media_${middle}`)}>
                  {middle === 'play' ? <Play size={22} fill="currentColor" /> : middle === 'pause' ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Square size={18} fill="currentColor" />}
                </button>
              )}
              {can(e, FEAT.NEXT) && <button type="button" className="sh-rb" aria-label="Next" onClick={press('media_next_track')}><SkipForward size={18} fill="currentColor" /></button>}
              {can(e, FEAT.REPEAT) && (
                <button type="button" className="sh-rb" aria-label={a.repeat === 'one' ? 'Repeat this song' : a.repeat === 'all' ? 'Repeat all' : 'Repeat'} aria-pressed={!!a.repeat && a.repeat !== 'off'}
                  onClick={press('repeat_set', { repeat: a.repeat === 'all' ? 'one' : a.repeat === 'one' ? 'off' : 'all' })}
                >{a.repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}</button>
              )}
            </div>
          )}
          {!off && can(e, FEAT.VOLUME) && volume !== null && (
            <Slider
              name="Volume"
              label="Volume"
              value={muted ? 0 : volume}
              text={(v) => (muted && v === 0 ? 'Muted' : `${v}%`)}
              onSet={loud}
              lead={can(e, FEAT.MUTE) && (
                <button type="button" className="sh-rb" aria-label="Mute" aria-pressed={muted} onClick={press('volume_mute', { is_volume_muted: !muted })}>
                  {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
              )}
            />
          )}
          {!off && !can(e, FEAT.VOLUME) && can(e, FEAT.VOLUME_STEP) && (
            <Line name="Volume">
              <div className="sh-pair">
                <button type="button" className="sh-rb" aria-label="Quieter" onClick={press('volume_down')}><Volume1 size={18} /></button>
                <button type="button" className="sh-rb" aria-label="Louder" onClick={press('volume_up')}><Volume2 size={18} /></button>
              </div>
            </Line>
          )}
          <div className="sd-lines">
            {!off && can(e, FEAT.SOURCE) && <Pick name="Source" value={a.source as string} options={optionsOf(a.source_list, String)} onPick={(v) => act('media_player.select_source', { source: v })} />}
            {!off && can(e, FEAT.SOUND_MODE) && <Pick name="Sound" value={a.sound_mode as string} options={optionsOf(a.sound_mode_list, prettyState)} onPick={(v) => act('media_player.select_sound_mode', { sound_mode: v })} />}
            {loaded && power && <Line name={<><Power size={15} aria-hidden /> Turned on</>}><Switch on label="On or off" onSet={flip} /></Line>}
          </div>
          {can(e, FEAT.GROUP) && <PlayIn e={e} />}
        </>
      )}
    </Body>
  );
}

function NowPlaying({ e, playing }: { e: HassEntity; playing: boolean }) {
  const a = e.attributes;
  const pic = a.entity_picture as string | undefined;
  const [broken, setBroken] = useState<string | null>(null);
  const Icon = a.device_class === 'tv' ? Tv : Speaker;
  const by = String(a.media_artist ?? a.media_series_title ?? a.app_name ?? '');
  return (
    <div className="sd-now">
      {pic && broken !== pic ? <img src={pic} alt="" onError={() => setBroken(pic)} /> : <span className="sd-noart" aria-hidden><Icon size={30} strokeWidth={1.7} /></span>}
      <div>
        <p className="sd-song">{String(a.media_title)}</p>
        {by && <p className="sd-sub">{by}</p>}
        {!playing && <p className="sd-sub">{stateWords(e)}</p>}
      </div>
    </div>
  );
}

const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`;
};

/** Tick marks fill as the song plays. Drag them only where the player can jump. */
function Progress({ e, playing, onSeek }: { e: HassEntity; playing: boolean; onSeek?: (s: number) => Promise<boolean> }) {
  const total = Number(e.attributes.media_duration);
  const at = Number(e.attributes.media_position);
  const stamp = Date.parse(String(e.attributes.media_position_updated_at ?? ''));
  const [, tick] = useState(0);
  const [live, setLive] = useState<number | null>(null);
  useEffect(() => {
    if (!playing || !total) return;
    const t = window.setInterval(() => { if (!document.hidden) tick((n) => n + 1); }, 1000);
    return () => window.clearInterval(t);
  }, [playing, total]);
  if (!total || !Number.isFinite(at)) return null;
  const now = Math.min(total, at + (playing && Number.isFinite(stamp) ? (Date.now() - stamp) / 1000 : 0));
  const pct = (now / total) * 100;
  const shown = live === null ? now : (live / 100) * total;
  return (
    <div className="sd-progress">
      {onSeek
        ? <Rail value={pct} label="Place in the song" text={(v) => clock((v / 100) * total)} atEnd onLive={setLive} onSet={(v) => onSeek(Math.round((v / 100) * total))} />
        : <span className="sh-rail" aria-hidden><Track p={pct / 100} /></span>}
      <div className="sd-axis"><span>{clock(shown)}</span><span>{clock(total)}</span></div>
    </div>
  );
}

/** "Bedroom HomePod mini (5) (MA)" is a name for the integration, not for people. */
const speaker = (e: HassEntity) => friendly(e).replace(/(\s*\((\d+|ma)\))+$/i, '');

type Makes = Map<string, string>;
/** The make of each speaker. Kept, so the next sheet has them in its first frame. */
const makes = new WeakMap<object, Makes>();

/** Other speakers of the same make that can play along. */
function PlayIn({ e }: { e: HassEntity }) {
  const source = useHassSource();
  const keys = useEntityKeys();
  const [platform, setPlatform] = useState(() => makes.get(source));
  useEffect(() => {
    if (platform) return;
    let live = true;
    void fetchRawRegistry(source).then((raw) => {
      const found: Makes = new Map((raw?.entities as { entity_id: string; platform?: string; hidden_by?: string | null }[] | undefined)?.filter((x) => !x.hidden_by && x.entity_id.startsWith('media_player.')).map((x) => [x.entity_id, x.platform ?? '']));
      if (raw) makes.set(source, found);
      if (live) setPlatform(found);
    });
    return () => { live = false; };
  }, [source, platform]);
  const others = useMemo(() => {
    if (!platform) return [];
    return Object.values(source.getStates()).filter((x) => x.entity_id.startsWith('media_player.') && x.entity_id !== e.entity_id && !isGone(x) && can(x, FEAT.GROUP)
      && platform.get(x.entity_id) === platform.get(e.entity_id) && speaker(x) !== speaker(e))
      .sort((a, b) => byText(speaker(a), speaker(b)));
  }, [source, keys, platform, e.entity_id]);
  if (!others.length) return null;
  const with_ = (e.attributes.group_members as string[] | undefined) ?? [];
  return (
    <section className="sd-part">
      <h3>Also play in</h3>
      <div className="sd-lines">{others.map((x) => <Along key={x.entity_id} lead={e.entity_id} other={x} on={with_.includes(x.entity_id)} />)}</div>
    </section>
  );
}

function Along({ lead, other, on }: { lead: string; other: HassEntity; on: boolean }) {
  const joiner = useAct(lead);
  const leaver = useAct(other.entity_id);
  const words = useAggregate((s) => (s[other.entity_id] ? stateWords(s[other.entity_id]) : ''), [other.entity_id]);
  const problem = joiner.problem ?? leaver.problem;
  return (
    <Line name={speaker(other)} sub={problem ?? words}>
      <Switch on={on} label={`Also play in ${speaker(other)}`}
        onSet={(v) => (v ? joiner.act('media_player.join', { group_members: [other.entity_id] }) : leaver.act('media_player.unjoin'))} />
    </Line>
  );
}
