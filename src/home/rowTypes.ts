import type { HassEntity } from '../types';
import type { Line } from './model';

export interface RowProps {
  line: Line;
  /** The card is half a column wide: controls sit under the name, or in the picture. */
  small?: boolean;
  /** The only line in a small card: a blind or garage door may fill it. */
  solo?: boolean;
}
export type P = RowProps & { e: HassEntity };

export const ICON = { size: 19, strokeWidth: 2 } as const;
