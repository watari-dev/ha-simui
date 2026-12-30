import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Moon, Sun, Wind, type LucideIcon,
} from 'lucide-react';
import { Tile } from '../components/Tile';
import { isDead } from '../home/status';
import { useActions, useTapHandler } from '../dashboard/useActions';
import type { WidgetProps } from '../types';
import { friendly, prettyState } from '../util';

const SKY: Record<string, LucideIcon> = {
  'clear-night': Moon, cloudy: Cloud, exceptional: Wind, fog: CloudFog, hail: CloudSnow, lightning: CloudLightning,
  'lightning-rainy': CloudLightning, partlycloudy: CloudSun, pouring: CloudRain, rainy: CloudDrizzle, snowy: CloudSnow,
  'snowy-rainy': CloudSnow, sunny: Sun, windy: Wind, 'windy-variant': Wind,
};
const WORD: Record<string, string> = {
  partlycloudy: 'Partly cloudy', 'clear-night': 'Clear', 'lightning-rainy': 'Storm', lightning: 'Storm', 'windy-variant': 'Windy', 'snowy-rainy': 'Sleet',
};
const word = (s: string) => WORD[s] ?? prettyState(s);

interface Day { datetime?: string; temperature?: number; condition?: string }

function dayName(iso: string | undefined): string {
  const t = Date.parse(iso ?? '');
  return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString(undefined, { weekday: 'short' });
}

/** The sky now, and the next few days when Home Assistant sends them. */
export function WeatherTile({ entity, actions, name }: WidgetProps) {
  const run = useActions();
  const onTap = useTapHandler(entity.entity_id, actions, () => run({ action: 'more-info' }, entity.entity_id));
  const a = entity.attributes;
  const dead = isDead(entity);
  const Icon = SKY[entity.state] ?? Cloud;
  const days = dead || !Array.isArray(a.forecast) ? [] : (a.forecast as Day[]).slice(0, 5);
  return (
    <Tile className={`simui-weather${dead ? ' is-off' : ''}`} onClick={onTap}>
      <div className="simui-wx-now">
        <Icon size={34} strokeWidth={1.8} aria-hidden />
        <strong className="simui-big">{dead || a.temperature == null ? '–' : `${Math.round(Number(a.temperature))}°`}</strong>
        <span className="simui-tt"><b>{dead ? 'Offline' : word(entity.state)}</b><span>{name ?? friendly(entity)}</span></span>
      </div>
      {days.length > 0 && (
        <div className="simui-wx-days">
          {days.map((d, i) => {
            const Sky = SKY[d.condition ?? ''] ?? Cloud;
            return (
              <span key={d.datetime ?? i}>
                {dayName(d.datetime)}
                <Sky size={18} aria-label={word(d.condition ?? '')} />
                <b>{d.temperature != null ? `${Math.round(d.temperature)}°` : '–'}</b>
              </span>
            );
          })}
        </div>
      )}
    </Tile>
  );
}
