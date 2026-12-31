import type { HassEntities } from '../types';

/** The first believable temperature of a room. A flat or freezing "reading" is a broken sensor. */
export function warmthOf(ids: string[], states: HassEntities): { id: string; v: number } | null {
  for (const id of ids) {
    const e = states[id];
    const raw = id.startsWith('climate.') ? e?.attributes.current_temperature : e?.state;
    const v = Number(raw);
    if (!e || raw == null || raw === '' || !Number.isFinite(v)) continue;
    const f = e.attributes.unit_of_measurement === '°F' || Number(e.attributes.max_temp) > 50;
    if (f ? v !== 32 && v > -40 && v < 122 : v !== 0 && v > -40 && v < 50) return { id, v };
  }
  return null;
}
