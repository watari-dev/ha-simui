import type { HassEntity } from '../types';
import { clamp } from '../util';

const COLOR = new Set(['hs', 'rgb', 'rgbw', 'rgbww', 'xy']);

/** The light can take any colour, and is showing one now. */
export function showsColor(e: HassEntity): boolean {
  return e.state === 'on' && COLOR.has(String(e.attributes.color_mode)) && !!hueOf(e);
}

export function hueOf(e: HassEntity): [number, number] | null {
  const hs = e.attributes.hs_color as [number, number] | undefined;
  if (Array.isArray(hs)) return [Math.round(hs[0]), Math.round(hs[1])];
  const rgb = e.attributes.rgb_color as number[] | undefined;
  if (!Array.isArray(rgb)) return null;
  const [r, g, b] = rgb.map((x) => x / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return [0, 0];
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h * 60 + 360) % 360), Math.round((d / max) * 100)];
}

/**
 * The colour a lamp's disc, track and thumb take: the light's own colour, softened so
 * dark icons stay readable on it. White light runs from candle to daylight.
 */
export function lampColor(e: HassEntity | undefined): string {
  if (!e) return 'oklch(.89 .085 84)';
  const hs = hueOf(e);
  if (COLOR.has(String(e.attributes.color_mode)) && hs && hs[1] > 12) {
    return `hsl(${Math.round(hs[0])} ${Math.round(40 + hs[1] * 0.4)}% ${Math.round(86 - hs[1] * 0.12)}%)`;
  }
  const k = Number(e.attributes.color_temp_kelvin) || (e.attributes.color_temp ? 1e6 / Number(e.attributes.color_temp) : 2900);
  const t = clamp((k - 2200) / 3300, 0, 1);
  return `oklch(${(0.88 + 0.06 * t).toFixed(3)} ${(0.095 * (1 - t) + 0.012).toFixed(3)} ${Math.round(82 + 8 * t)})`;
}
