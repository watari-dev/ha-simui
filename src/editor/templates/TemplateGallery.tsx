import { useMemo } from 'react';
import { Sheet } from '../../components/Sheet';
import { useAreas, useRegistry } from '../../dashboard/areas';
import { useHassSource } from '../../hass/context';
import { CardPicture } from '../CardPicture';
import { goodIds } from '../samples';
import type { BlockConfig } from '../types';
import { TEMPLATES, type PageTemplate, type TemplateContext } from './templates';

/** Whole pages, already filled with this home's devices. */
export function TemplateGallery({ replaces, onPick, onClose }: {
  /** The page has cards that a ready-made page would take the place of. */
  replaces: boolean;
  onPick: (blocks: BlockConfig[]) => void;
  onClose: () => void;
}) {
  const source = useHassSource();
  const registry = useRegistry();
  const rooms = !!useAreas();
  const ctx = useMemo<TemplateContext>(() => { const states = source.getStates(); return { states, ids: goodIds(states, registry), rooms }; }, [source, registry, rooms]);
  return (
    <Sheet open title="Ready-made pages" className="is-wide" onClose={onClose}>
      <p className="simui-gal-hint">{replaces ? 'This takes the place of the cards you have here. Undo brings them back.' : 'Pick one, then change anything you like.'}</p>
      <div className="simui-gal-grid is-pages">
        {TEMPLATES.map((t) => <TemplateCard key={t.id} template={t} ctx={ctx} onPick={onPick} />)}
      </div>
    </Sheet>
  );
}

function TemplateCard({ template, ctx, onPick }: { template: PageTemplate; ctx: TemplateContext; onPick: (blocks: BlockConfig[]) => void }) {
  const blocks = useMemo(() => template.build(ctx), [template, ctx]);
  if (!blocks.length) return null;
  return (
    <div className="simui-gal-card">
      <CardPicture blocks={blocks} />
      <button type="button" onClick={() => onPick(template.build(ctx))}><b>{template.name}</b><small>{template.description}</small></button>
    </div>
  );
}
