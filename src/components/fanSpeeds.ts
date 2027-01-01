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

/** "Speed 5" for a fan with ten steps, "50%" for one that takes any number. */
export function speedWords(e: HassEntity, percentage: number): string {
  if (percentage <= 0) return 'Off';
  const count = Math.round(100 / Number(e.attributes.percentage_step));
  if (!(count > 1 && count <= 12)) return `${Math.round(percentage)}%`;
  const n = Math.min(count, Math.max(1, Math.round((percentage / 100) * count)));
  return NAMES[count]?.[n - 1] ?? `Speed ${n}`;
}

/** The step a percentage belongs to: a fan with ten speeds has nothing between 40 and 50. */
export function toStep(e: HassEntity, percentage: number): number {
  const step = Number(e.attributes.percentage_step);
  return percentage <= 0 || !(step > 0) ? Math.max(0, percentage) : Math.min(100, Math.max(1, Math.round(percentage / step)) * step);
}
