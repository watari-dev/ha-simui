import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, Copy, Trash2, X } from 'lucide-react';
import { useOverlayRoot } from '../components/OverlayRoot';
import type { HassEntities } from '../types';
import { friendly } from '../util';
import { cardName } from './cardName';
import { ActionSettings } from './inspectors/ActionSettings';
import { CardExtras, CardSettings, type MemberProps } from './inspectors/CardSettings';
import { Field, Text } from './inspectors/controls';
import type { BlockConfig, TileConfig } from './types';

/** A plain card has one device: what happens on a tap belongs to that device. */
const single = (b: BlockConfig) => (b.type === 'card' || b.type === 'hero') && !b.options?.statVariant && !b.options?.graph;

/**
 * The settings of one card, or of one device on it. A sheet at the bottom of a phone, a card
 * at the side of anything wider. The page stays in reach, so every change shows at once.
 */
export function Inspector({ block, entityId, states, onChange, onTile, onBack, onCopy, onRemove, onClose, ...members }: {
  block: BlockConfig;
  /** Set when one device on the card is open. */
  entityId?: string;
  states: HassEntities;
  onChange: (patch: Partial<BlockConfig>) => void;
  onTile: (entityId: string, patch: Partial<TileConfig>) => void;
  onBack: () => void;
  onCopy: () => void;
  onRemove: () => void;
  onClose: () => void;
} & MemberProps) {
  const layer = useOverlayRoot();
  const ref = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const place = `${block.id}/${entityId ?? ''}`;
  // Each card opens at the top, with the keyboard already in its settings.
  useEffect(() => {
    body.current?.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, [place]);

  const lone = single(block) ? block.entityIds[0] : undefined;
  const tapOn = entityId ?? lone;
  const title = entityId ? block.tiles?.[entityId]?.name || (states[entityId] ? friendly(states[entityId]) : entityId) : cardName(block, states);
  return createPortal(
    <aside ref={ref} className="simui-overlay simui-insp" aria-label={`Settings for ${title}`} tabIndex={-1}>
      <header className="simui-insp-head">
        {entityId && <button type="button" className="simui-iconbtn-h" aria-label="Back to the card" onClick={onBack}><ChevronLeft size={18} /></button>}
        <h2>{title}</h2>
        <button type="button" className="simui-iconbtn-h" aria-label="Close settings" onClick={onClose}><X size={18} /></button>
      </header>
      <div ref={body} className="simui-insp-body" key={place}>
        {entityId ? (
          <Field label="Name">
            <Text value={block.tiles?.[entityId]?.name ?? ''} placeholder={states[entityId] ? friendly(states[entityId]) : entityId} onChange={(name) => onTile(entityId, { name })} />
          </Field>
        ) : <CardSettings block={block} states={states} onChange={onChange} {...members} />}
        <More>
          {!entityId && <CardExtras block={block} states={states} onChange={onChange} />}
          {tapOn && <ActionSettings key={tapOn} entityId={tapOn} actions={block.tiles?.[tapOn]?.actions ?? {}} states={states} onChange={(actions) => onTile(tapOn, { actions })} />}
        </More>
        <div className="simui-insp-foot">
          {entityId ? (
            <button type="button" className="simui-epill" onClick={() => { members.onRemoveEntity(entityId); onBack(); }}><Trash2 size={16} aria-hidden />Take off this card</button>
          ) : (
            <>
              <button type="button" className="simui-epill" onClick={onCopy}><Copy size={16} aria-hidden />Duplicate</button>
              <button type="button" className="simui-epill" onClick={onRemove}><Trash2 size={16} aria-hidden />Remove</button>
            </>
          )}
        </div>
      </div>
    </aside>,
    layer ?? document.body,
  );
}

function More({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="simui-more">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>More options<ChevronDown size={16} aria-hidden /></button>
      {open && <div>{children}</div>}
    </div>
  );
}
