import { useState } from 'react';
import type { HassEntity } from '../../types';
import { prettyState } from '../../util';
import { Choice } from '../../components/Controls';
import { useAct } from '../../components/useAct';
import { hueOf, lampColor } from '../../home/lampColor';
import { Body, Headline, Line, Slider, Switch } from './parts';
import { isGone, stateWords } from './words';
import { colorsOf, kelvinOf, warmthOf } from '../../components/lightKinds';

const OMIT = [
  'brightness', 'color_temp', 'color_temp_kelvin', 'min_color_temp_kelvin', 'max_color_temp_kelvin', 'min_mireds', 'max_mireds', 'hs_color', 'rgb_color',
  'rgbw_color', 'rgbww_color', 'xy_color', 'supported_color_modes', 'color_mode', 'effect', 'effect_list',
];

/** What lamps call "no effect", when they have a word for it. */
const NO_EFFECT = /^(none|off|no effect)$/i;

/** `ids`: the lamps behind one line. `lit` says how many of them are on. */
export function LightDetail({ e, ids, lit }: { e: HassEntity; ids?: string[]; lit?: string }) {
  const { act, problem } = useAct(ids ?? e.entity_id);
  const [live, setLive] = useState<number | null>(null);
  const on = e.state === 'on';
  const { dims, white, color } = colorsOf(e);
  const level = on ? Math.max(1, Math.round((Number(e.attributes.brightness ?? 255) / 255) * 100)) : 0;
  const shown = live ?? level;
  const hue = hueOf(e);
  const showing = on && white && e.attributes.color_mode === 'color_temp';
  const [minK, maxK] = kelvinOf(e);
  const effects = on && Array.isArray(e.attributes.effect_list) ? (e.attributes.effect_list as string[]) : [];
  const effect = e.attributes.effect as string | undefined;
  // A white lamp reports a colour as well, and a coloured one a warmth. Only one of them is what you see.
  const tinted = !showing && (hue?.[1] ?? 0) > 5;
  const words = isGone(e) || !dims ? stateWords(e) : shown > 0 ? `${shown}%` : 'Off';

  return (
    <Body e={e} problem={problem} more={{ omit: OMIT, noHistory: !!ids, noChanges: !!ids }}>
      <Headline
        e={e}
        words={words}
        sub={lit}
        control={<Switch on={on} label="Light" onSet={(v) => act(v ? 'light.turn_on' : 'light.turn_off')} />}
      />
      {!isGone(e) && dims && (
        <Slider
          label="Brightness"
          value={level}
          text={(v) => (v > 0 ? `${v}%` : 'Off')}
          lamp={on ? lampColor(e) : 'var(--plain)'}
          onLive={setLive}
          onSet={(v) => (v > 0 ? act('light.turn_on', { brightness_pct: v }) : act('light.turn_off'))}
        />
      )}
      {on && white && (
        <Slider
          name="Warmth"
          label="Warmth"
          look="warmth"
          value={showing ? Number(e.attributes.color_temp_kelvin) || minK : minK}
          min={minK}
          max={maxK}
          step={50}
          text={showing ? warmthOf : () => ''}
          lamp={showing ? lampColor(e) : 'var(--plain)'}
          onSet={(k) => act('light.turn_on', { color_temp_kelvin: k })}
        />
      )}
      {on && color && (
        <Slider
          name="Colour"
          label="Colour"
          look="hue"
          value={hue?.[0] ?? 0}
          max={359}
          text={tinted ? hueName : () => ''}
          onSet={(h) => act('light.turn_on', { hs_color: [h, tinted ? Math.max(20, Math.round(hue?.[1] ?? 0)) : 80] })}
        />
      )}
      {/* Pale colours, and the way back for a lamp with no white setting. */}
      {on && color && (tinted || !white) && (
        <Slider
          name="Strength of colour"
          label="Strength of colour"
          look="strength"
          value={hue?.[1] ?? 0}
          text={(v) => (v < 5 ? 'White' : `${v}%`)}
          lamp={lampColor(e)}
          onSet={(s) => act('light.turn_on', { hs_color: [Math.round(hue?.[0] ?? 0), s] })}
        />
      )}
      {effects.length > 0 && (
        <Line name="Effect">
          <Choice
            label="Effect"
            value={effect && !NO_EFFECT.test(effect) ? effect : effects.find((v) => NO_EFFECT.test(v))}
            placeholder="None"
            options={effects.map((v) => ({ value: v, label: NO_EFFECT.test(v) ? 'None' : prettyState(v) }))}
            onPick={(v) => act('light.turn_on', { effect: v })}
          />
        </Line>
      )}
    </Body>
  );
}

const HUES: [number, string][] = [[15, 'Red'], [40, 'Orange'], [65, 'Yellow'], [165, 'Green'], [195, 'Turquoise'], [250, 'Blue'], [290, 'Violet'], [340, 'Pink'], [361, 'Red']];
const hueName = (h: number): string => HUES.find(([to]) => h < to)?.[1] ?? 'Red';
