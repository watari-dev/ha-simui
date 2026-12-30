import '../editor.css';

export interface EmptyStateProps {
  title?: string;
  hint?: string;
  /** Leave out where a ready-made page makes no sense, such as one room. */
  onPickTemplate?: () => void;
  onAddCard: () => void;
}

/** What an empty page says while it is being edited. */
export function EmptyState({
  title = 'Nothing here yet',
  hint = 'Add a card, or start from a ready-made page and change what you like.',
  onPickTemplate,
  onAddCard,
}: EmptyStateProps) {
  return (
    <div className="simui-empty">
      <h2>{title}</h2>
      <p>{onPickTemplate ? hint : 'Add a card to begin.'}</p>
      <div>
        <button type="button" className="simui-epill is-strong" onClick={onAddCard}>Add a card</button>
        {onPickTemplate && <button type="button" className="simui-epill" onClick={onPickTemplate}>Start from a ready-made page</button>}
      </div>
    </div>
  );
}
