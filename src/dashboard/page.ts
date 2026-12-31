import { createContext, useContext } from 'react';
import type { Whose } from '../inTurn';
import type { Route } from './navigation';

/** The page something is on. The same object for as long as the page lives. */
export interface PageOf extends Whose {
  route: Route;
  /** Parts of it that still have to be drawn. */
  left: number;
}

const Ctx = createContext<PageOf>({ route: { kind: 'home' }, waiting: false, left: 0 });
export const PageProvider = Ctx.Provider;
export const usePage = () => useContext(Ctx);
/** Its address. It never changes, unlike `useRoute`. */
export const usePageRoute = (): Route => usePage().route;
