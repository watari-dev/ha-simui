import { useEntity } from '../hass/context';
import type { HassEntity } from '../types';
import type { TileFeature } from '../widgets/tileContract';
import { domainOf } from '../util';
import { hueOf, lampColor } from '../home/lampColor';
import { Rail } from '../home/Rail';
import { TileFeatures } from './TileFeatures';
import { colorsOf, kelvinOf, warmthOf } from './lightKinds';
import { useAct } from './useAct';

const CONTROLLABLE = new Set(['light', 'climate', 'cover', 'fan', 'lock', 'alarm_control_panel']);

/** Whether the right-click menu has anything to put on top for this device. */
export const isControllable = (entityId: string): boolean => CONTROLLABLE.has(domainOf(entityId));

/** The few controls worth having without opening the sheet. Shown at the top of the menu. */
export function QuickControls({ entityId, compact }: { entityId: string; compact?: boolean }) {
  const e = useEntity(entityId);
  if (!e || e.state === 'unavailable') return null;
  if (domainOf(entityId) === 'light') return <LightControls e={e} compact={compact} />;
  const features = featuresFor(e);
  if (!features.length) return null;
  return <div className={`simui-qc${compact ? ' compact' : ''}`}><TileFeatures entity={e} features={features} /></div>;
}

function featuresFor(e: HassEntity): TileFeature[] {
  switch (domainOf(e.entity_id)) {
    case 'climate': {
      const modes = (e.attributes.hvac_modes as string[] | undefined) ?? [];
      return [...(modes.length ? [{ type: 'climate-hvac-modes', modes, style: 'icons' } as const] : []), { type: 'target-temperature' }];
    }
    case 'cover': return [{ type: 'cover-open-close' }];
    case 'fan': return [{ type: 'fan-speed' }, { type: 'fan-oscillate' }];
    case 'lock': return [{ type: 'lock-commands' }];
    case 'alarm_control_panel': return [{ type: 'alarm-modes', modes: ['armed_home', 'armed_away', 'armed_night', 'disarmed'] }];
    default: return [];
  }
}

function LightControls({ e, compact }: { e: HassEntity; compact?: boolean }) {
  const { act, problem } = useAct(e.entity_id);
  const on = e.state === 'on';
  const { dims, white, color } = colorsOf(e);
  const level = on ? Math.max(1, Math.round((Number(e.attributes.brightness ?? 255) / 255) * 100)) : 0;
  const [min, max] = kelvinOf(e);
  const toK = (v: number) => Math.round((min + ((max - min) * v) / 100) / 50) * 50;
  const showing = e.attributes.color_mode === 'color_temp';
  const k = showing ? Number(e.attributes.color_temp_kelvin) || min : min;
  const hue = hueOf(e);
  if (!dims) return null;
  return (
    <div className={`simui-qc light${compact ? ' compact' : ''}`} style={{ '--lamp': on ? lampColor(e) : 'var(--plain)' } as React.CSSProperties}>
      <Rail value={level} label="Brightness" text={(v) => (v > 0 ? `${v}%` : 'Off')} onSet={(v) => (v > 0 ? act('light.turn_on', { brightness_pct: v }) : act('light.turn_off'))} />
      {on && white && (
        <div className="is-warmth">
          <Rail value={((k - min) / (max - min || 1)) * 100} label="Warmth" text={(v) => warmthOf(toK(v))} onSet={(v) => act('light.turn_on', { color_temp_kelvin: toK(v) })} />
        </div>
      )}
      {on && color && (
        <Rail hue value={((hue?.[0] ?? 0) / 360) * 100} label="Colour" text={(v) => `Hue ${Math.round(v * 3.6)}`}
          onSet={(v) => act('light.turn_on', { hs_color: [Math.min(359, Math.round(v * 3.6)), Math.max(60, Math.round(hue?.[1] ?? 0))] })} />
      )}
      {problem && <p className="simui-feat-problem" role="alert">{problem}</p>}
    </div>
  );
}
