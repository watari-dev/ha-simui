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

/** What the sheet is opened with: one entity, or a set we grouped ourselves. */
export const sheetId = (l: Line) => (l.ac ? l.ac : l.ids.length === 1 ? l.ids[0] : `set:${l.name}|${l.ids.join(',')}`);

/** Where a line is, when it is shown away from its room: "Living Room · 71%". */
export const PlaceContext = createContext('');
