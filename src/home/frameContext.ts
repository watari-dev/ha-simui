import { createContext, useContext, type RefObject } from 'react';
import type { ContextMenuItem } from '../components/ContextMenu';

/** What stands around the page, so a page knows what it need not offer itself. */
export interface FrameState {
  /** The list of rooms is beside the page. Home is in it. */
  list: boolean;
  /** The bar at the bottom of a phone is there. */
  bar: boolean;
  /** What only the open page offers, for the bar's More. */
  own: RefObject<ContextMenuItem[]>;
  find: () => void;
}

export const FrameContext = createContext<FrameState>({ list: false, bar: false, own: { current: [] }, find: () => {} });
export const useFrame = () => useContext(FrameContext);
