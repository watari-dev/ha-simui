import type { HassEntity } from '../types';

const COLOR = ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'];

/** What a lamp can do. The list it reports wins; an older or partial report is read from what it shows. */
export function colorsOf(e: HassEntity): { dims: boolean; white: boolean; color: boolean } {
  const modes = e.attributes.supported_color_modes as string[] | undefined;
  const list = Array.isArray(modes) ? modes : [String(e.attributes.color_mode ?? '')].filter(Boolean);
  return {
    dims: list.some((m) => m !== 'onoff' && m !== 'unknown') || (!list.length && e.attributes.brightness != null),
    white: list.includes('color_temp'),
    color: list.some((m) => COLOR.includes(m)),
  };
}

export const kelvinOf = (e: HassEntity): [min: number, max: number] =>
  [Number(e.attributes.min_color_temp_kelvin) || 2200, Number(e.attributes.max_color_temp_kelvin) || 6500];

export const warmthOf = (k: number): string => (k < 2700 ? 'Candle' : k < 3500 ? 'Warm' : k < 4800 ? 'Neutral' : 'Daylight');
