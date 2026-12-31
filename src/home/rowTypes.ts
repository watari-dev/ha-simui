import type { HassEntity } from '../types';
import type { Line } from './model';

export interface RowProps {
  line: Line;
}
export type P = RowProps & { e: HassEntity };

export const ICON = { size: 19, strokeWidth: 2 } as const;
