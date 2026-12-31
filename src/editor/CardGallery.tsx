import { useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { CardPicture } from './CardPicture';
import { SearchField } from './SearchField';
import { kindsFor } from './cardKinds';
import type { BlockConfig, CardKind, PreviewContext } from './types';

/** Every card you can add, drawn with devices from this home. */
export function CardGallery({ preview, onPick, onTemplates, onClose }: {
  preview: PreviewContext;
  onPick: (block: BlockConfig) => void;
  /** A ready-made page. Left out for one room, where a page for the whole home makes no sense. */
  onTemplates?: () => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const kinds = useMemo(() => kindsFor(preview), [preview]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = kinds.filter((k) => words.every((w) => `${k.label} ${k.description} ${k.group}`.toLowerCase().includes(w)));
  const groups = [...new Set(found.map((k) => k.group))];
  return (
    <Sheet open title="Add a card" className="is-wide" onClose={onClose}>
      <div className="simui-gal-top"><SearchField value={q} label="Find a card" onChange={setQ} /></div>
      {groups.map((g) => (
        <section key={g} className="simui-gal-group">
          <h3>{g}</h3>
          <div className="simui-gal-grid">
            {found.filter((k) => k.group === g).map((k) => <GalleryCard key={k.id} kind={k} preview={preview} onPick={onPick} />)}
          </div>
        </section>
      ))}
      {!found.length && <p className="simui-none">No card called “{q}”.</p>}
      {onTemplates && !q && <button type="button" className="simui-epill simui-gal-more" onClick={onTemplates}>Start from a ready-made page instead</button>}
    </Sheet>
  );
}

function GalleryCard({ kind, preview, onPick }: { kind: CardKind; preview: PreviewContext; onPick: (block: BlockConfig) => void }) {
  // Made once: typing in the search field must not pick other devices or draw charts again.
  const blocks = useMemo(() => [{ ...kind.make(preview.sample(kind), preview.states), title: undefined }], [kind, preview]);
  return (
    <div className="simui-gal-card">
      <CardPicture blocks={blocks} />
      <button type="button" onClick={() => onPick(kind.make(preview.sample(kind), preview.states))}><b>{kind.label}</b><small>{kind.description}</small></button>
    </div>
  );
}
