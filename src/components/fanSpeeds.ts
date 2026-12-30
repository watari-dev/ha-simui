import type { HassEntity } from '../types';
import type { Option } from './Controls';

const NAMES: Record<number, string[]> = { 2: ['Low', 'High'], 3: ['Low', 'Medium', 'High'] };

/** A fan with a few fixed speeds, as buttons. `null` when it takes any percentage. */
export function speedsOf(e: HassEntity): Option[] | null {
  const step = Number(e.attributes.percentage_step);
  const count = Math.round(100 / step);
  if (!step || count < 1 || count > 6) return null;
  const names = NAMES[count] ?? Array.from({ length: count }, (_, i) => (count === 1 ? 'On' : String(i + 1)));
  return [{ value: '0', label: 'Off' }, ...names.map((label, i) => ({ value: String(Math.round(step * (i + 1))), label }))];
}
