import { createContext, useContext } from 'react';
import type { Line } from './model';

export interface HomeActions {
  /** Open the detail sheet for a line. */
  open: (line: Line) => void;
  /** Right-click or press-and-hold menu. */
  menu: (x: number, y: number, line: Line) => void;
  goPower: () => void;
}

const Ctx = createContext<HomeActions>({ open: () => {}, menu: () => {}, goPower: () => {} });
export const HomeActionsProvider = Ctx.Provider;
export const useHomeActions = () => useContext(Ctx);
