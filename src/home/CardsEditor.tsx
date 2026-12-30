import { BlockGrid } from '../dashboard/BlockGrid';
import type { Block } from '../dashboard/types';
import type { useEditableSurface } from '../dashboard/useEditableSurface';
import { CardGrid } from '../editor/CardGrid';
import { EditorToolbar, EmptyState } from '../editor/chrome';

export const Cards = ({ blocks }: { blocks: Block[] }) => <BlockGrid blocks={blocks} />;

/** The cards people add under their rooms. */
export function CardsEditor({ cards }: { cards: ReturnType<typeof useEditableSurface> }) {
  return (
    <div className="simui-app">
      <header className="simui-head is-editing">
        <h1 className="simui-head-title">Your cards</h1>
        <EditorToolbar />
      </header>
      <div className="simui-content">
        {cards.blocks.length ? <CardGrid blocks={cards.blocks} /> : (
          <EmptyState title="Add your first card" hint="Cards sit under your rooms on Home." onAddCard={cards.openGallery} onPickTemplate={cards.openTemplates} />
        )}
      </div>
    </div>
  );
}
