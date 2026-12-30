import { uid } from '../util';
import type { BlockConfig } from './types';

/** A copy of a card that shares nothing with the first one, not even its id. */
export const detachBlock = (block: BlockConfig): BlockConfig =>
  ({ ...(JSON.parse(JSON.stringify(block)) as BlockConfig), id: uid() });
