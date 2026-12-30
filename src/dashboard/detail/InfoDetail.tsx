import { useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, ExternalLink, Moon, Sun, Wind } from 'lucide-react';
import type { HassEntity } from '../../types';
import { useHassSource } from '../../hass/context';
import { friendly } from '../../util';
import { ConfirmButton } from '../../components/Controls';
import { useAct } from '../../components/useAct';
import { Body, Headline, Line } from './parts';
import { can, isGone, reading, stateWords, withUnit } from './words';

export function PersonDetail({ e }: { e: HassEntity }) {
  const [broken, setBroken] = useState(false);
  const pic = e.attributes.entity_picture as string | undefined;
  return (
    <Body e={e} more={{ omit: ['id', 'user_id', 'source', 'source_type', 'device_trackers'] }}>
      <Headline e={e} control={pic && !broken && <img className="sd-face" src={pic} alt="" onError={() => setBroken(true)} />} />
    </Body>
  );
}

const SKY: Record<string, typeof Cloud> = {
  'clear-night': Moon, cloudy: Cloud, fog: CloudFog, hail: CloudSnow, lightning: CloudLightning, 'lightning-rainy': CloudLightning, partlycloudy: CloudSun,
  pouring: CloudRain, rainy: CloudRain, snowy: CloudSnow, 'snowy-rainy': CloudSnow, sunny: Sun, windy: Wind, 'windy-variant': Wind,
};

interface Day { datetime?: string; condition?: string; temperature?: number | null; templow?: number | null; precipitation_probability?: number | null }

/** The days ahead. Home Assistant sends them only while someone is looking. */
function useForecast(e: HassEntity): Day[] {
  const source = useHassSource();
  const kind = can(e, 1) ? 'daily' : can(e, 4) ? 'twice_daily' : can(e, 2) ? 'hourly' : null;
  const [days, setDays] = useState<Day[]>([]);
  const id = e.entity_id;
  useEffect(() => {
    if (!kind || !source.connection) return;
    let off: (() => void) | undefined;
    let gone = false;
    source.connection
      .subscribeMessage<{ forecast?: Day[] | null }>((m) => setDays(m.forecast ?? []), { type: 'weather/subscribe_forecast', forecast_type: kind, entity_id: id })
      .then((f) => { if (gone) void f(); else off = () => void f(); })
      .catch(() => { /* this weather service has no forecast */ });
    return () => { gone = true; off?.(); };
  }, [source, id, kind]);
  const old = e.attributes.forecast; // before 2024.4 it came with the state
  return days.length ? days : Array.isArray(old) ? (old as Day[]) : [];
}

export function WeatherDetail({ e }: { e: HassEntity }) {
  const a = e.attributes;
  const days = useForecast(e).slice(0, 5);
  const hourly = days.length > 1 && Date.parse(days[1].datetime ?? '') - Date.parse(days[0].datetime ?? '') < 12 * 3_600_000 - 1;
  const temp = a.temperature == null ? null : Math.round(Number(a.temperature));
  const facts: [string, string][] = ([
    ['Feels like', a.apparent_temperature, '°'], ['Humidity', a.humidity, '%'], ['Wind', a.wind_speed, String(a.wind_speed_unit ?? '')], ['UV index', a.uv_index, ''],
  ] as [string, unknown, string][]).flatMap(([k, v, unit]) => (v == null || !Number.isFinite(Number(v)) ? [] : [[k, withUnit(reading(Number(v)), unit)]] as [string, string][]));
  return (
    <Body e={e} more={{ omit: [...Object.keys(a).filter((k) => /_unit$/.test(k)), 'forecast', 'temperature', 'apparent_temperature', 'humidity', 'wind_speed', 'uv_index'], noHistory: true, noChanges: true }}>
      <Headline e={e} words={isGone(e) || temp === null ? undefined : `${temp}°, ${stateWords(e).toLowerCase()}`} sub={null} />
      {!isGone(e) && (
        <>
          {days.length > 1 && (
            <ul className="sd-days" aria-label="The days ahead">
              {days.map((d, i) => {
                const Icon = SKY[d.condition ?? ''] ?? CloudMoon;
                const t = Date.parse(d.datetime ?? '');
                const when = !Number.isFinite(t) ? '' : hourly ? new Date(t).toLocaleTimeString([], { hour: 'numeric' }) : new Date(t).toLocaleDateString([], { weekday: 'short' });
                return (
                  <li key={i}>
                    <span>{when}</span>
                    <Icon size={22} strokeWidth={1.8} aria-label={stateWords(e, d.condition ?? '')} />
                    <b>{d.temperature == null ? '' : `${Math.round(d.temperature)}°`}</b>
                    {d.templow != null && <span>{Math.round(d.templow)}°</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {facts.length > 0 && <div className="sd-lines">{facts.map(([k, v]) => <Line key={k} name={k}><b className="sd-value">{v}</b></Line>)}</div>}
        </>
      )}
    </Body>
  );
}

const UPDATE = { INSTALL: 1 };

export function UpdateDetail({ e }: { e: HassEntity }) {
  const { act, problem } = useAct(e.entity_id);
  const a = e.attributes;
  const ready = e.state === 'on';
  const busy = a.in_progress === true || typeof a.in_progress === 'number';
  const part = typeof a.update_percentage === 'number' ? a.update_percentage : typeof a.in_progress === 'number' ? a.in_progress : null;
  const link = typeof a.release_url === 'string' && /^https?:\/\//.test(a.release_url) ? a.release_url : null;
  const latest = a.latest_version == null ? '' : String(a.latest_version);
  return (
    <Body e={e} problem={problem} more={{ omit: ['installed_version', 'latest_version', 'in_progress', 'update_percentage', 'release_url', 'release_summary', 'title', 'skipped_version', 'display_precision'], noHistory: true }}>
      <Headline e={e} words={busy ? `Installing${part !== null ? `, ${Math.round(part)}%` : ''}` : undefined} sub={a.title && String(a.title) !== friendly(e) ? String(a.title) : null} />
      {!isGone(e) && (
        <>
          <div className="sd-lines">
            {a.installed_version != null && <Line name="Installed"><b className="sd-value">{String(a.installed_version)}</b></Line>}
            {ready && latest && <Line name="New"><b className="sd-value">{latest}</b></Line>}
          </div>
          {typeof a.release_summary === 'string' && a.release_summary && <p className="sd-text-block">{a.release_summary}</p>}
          {link && <a className="sd-link" href={link} target="_blank" rel="noopener noreferrer">What is new<ExternalLink size={14} aria-hidden /></a>}
          {ready && !busy && (
            <div className="sd-buttons">
              {can(e, UPDATE.INSTALL) && <ConfirmButton className="sh-pill is-strong" name="Install the update" again="Tap again to install" onConfirm={() => void act('update.install')}>Install</ConfirmButton>}
              <button type="button" className="sh-pill" onClick={() => void act('update.skip')}>Skip this one</button>
            </div>
          )}
        </>
      )}
    </Body>
  );
}
