import { memo } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Near } from '../components/Near';
import { BlockBody } from '../dashboard/BlockChrome';
import type { BlockConfig } from './types';

/**
 * The real cards, small. Drawn only once they scroll into view, and inert: nothing in a
 * picture can be tapped, focused or read out.
 */
export const CardPicture = memo(function CardPicture({ blocks }: { blocks: BlockConfig[] }) {
  return (
    <div className="simui-gal-pic" inert aria-hidden>
      <Near height={120}>
        <div className="simui-gal-zoom">
          {blocks.map((b) => <ErrorBoundary key={b.id} fallback={null}><BlockBody block={b} /></ErrorBoundary>)}
        </div>
      </Near>
    </div>
  );
});
