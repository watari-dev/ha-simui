import { memo, useEffect, useMemo, useRef, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical, MoveHorizontal, X } from 'lucide-react';
import { useHassSource } from '../hass/context';
import { BlockBody } from '../dashboard/BlockChrome';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { cardName } from './cardName';
import { useOverlayRoot } from '../components/OverlayRoot';
import { useReorder, type Reorder } from './drag/useReorder';
import { useEditor } from './store';
import type { BlockConfig, BlockSpan } from './types';

const SIZES: { span: BlockSpan; name: string }[] = [{ span: 1, name: 'small' }, { span: 2, name: 'medium' }, { span: 'full', name: 'full width' }];
const sizeOf = (s: BlockSpan) => (s === 'full' || (typeof s === 'number' && s > 2) ? 2 : s === 2 ? 1 : 0);
const spanClass = (s: BlockSpan) => ['', ' span-2', ' span-full'][sizeOf(s)];

/**
 * The cards of a page while they are being edited. Tap one to change it, drag it to move it.
 * The card under the marks is the real one, but it is inert: no tap here can reach a lock.
 */
export function CardGrid({ blocks }: { blocks: BlockConfig[] }) {
  const editor = useEditor();
  const source = useHassSource();
  const overlay = useOverlayRoot();
  const now = useRef(editor);
  now.current = editor;
  const drag = useReorder({
    mode: 'grid',
    nameOf: (id) => { const b = blocks.find((x) => x.id === id); return b ? cardName(b, source.getStates()) : ''; },
    onMove: editor.moveBlock,
  });
  const act = useMemo(() => ({
    open: (id: string) => { now.current.selectBlock(id); now.current.openInspector(); },
    size: (id: string, span: BlockSpan) => now.current.resizeBlock(id, span),
    remove: (id: string) => now.current.removeBlock(id),
  }), []);
  const picked = editor.selection.kind === 'none' ? null : editor.selection.blockId;
  return (
    <>
      <div ref={drag.box} className="simui-grid simui-surface-grid simui-cardgrid">
        {blocks.map((b) => (
          <EditCard key={b.id} block={b} name={cardName(b, source.getStates())} picked={picked === b.id} act={act} grip={drag.grip} body={drag.body} />
        ))}
      </div>
      {!picked && blocks.length > 0 && (
        createPortal(
          <aside className="simui-overlay simui-side">
            <b>Pick a card</b>
            <p>Its settings open here. Drag a card to move it, or pull its right edge to make it wider.</p>
          </aside>,
          overlay ?? document.body,
        )
      )}
      {drag.said}
    </>
  );
}

interface Act { open: (id: string) => void; size: (id: string, span: BlockSpan) => void; remove: (id: string) => void }

const Body = memo(BlockBody);

const EditCard = memo(function EditCard({ block, name, picked, act, grip, body }: {
  block: BlockConfig; name: string; picked: boolean; act: Act; grip: Reorder['grip']; body: Reorder['body'];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const wasPicked = useRef(false);
  useEffect(() => {
    const main = ref.current?.querySelector<HTMLElement>('.simui-card-grab');
    if (picked) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    // The settings closed: keyboard focus was in them, so bring it back to their card.
    else if (wasPicked.current && main && !(main.getRootNode() as Document | ShadowRoot).activeElement?.closest('button, input, [tabindex]')) main.focus({ preventScroll: true });
    wasPicked.current = picked;
  }, [picked]);
  const at = sizeOf(block.span);
  const next = SIZES[(at + 1) % 3];
  return (
    <div ref={ref} data-move={block.id} className={`simui-block editing${spanClass(block.span)}${picked ? ' selected' : ''}`}>
      <div className="simui-card-body" inert>
        <ErrorBoundary fallback={<div className="simui-surface">This card could not be drawn</div>}><Body block={block} /></ErrorBoundary>
      </div>
      <button type="button" className="simui-card-grab" aria-label={`Change ${name}`} aria-pressed={picked} onClick={() => act.open(block.id)} {...body} />
      <button type="button" className="simui-card-btn grip" aria-label={`Move ${name}`} title="Drag, or use the arrow keys" {...grip}><GripVertical size={16} /></button>
      <button type="button" className="simui-card-btn size" aria-label={`${name} is ${SIZES[at].name}. Make it ${next.name}`} title={`Make it ${next.name}`} onClick={() => act.size(block.id, next.span)}><MoveHorizontal size={16} /></button>
      <button type="button" className="simui-card-btn x" aria-label={`Remove ${name}`} title="Remove" onClick={() => act.remove(block.id)}><X size={16} /></button>
      <Edge span={block.span} onSize={(span) => act.size(block.id, span)} />
    </div>
  );
});

/** The right edge, for a mouse. Everyone else has the size button and the settings. */
function Edge({ span, onSize }: { span: BlockSpan; onSize: (span: BlockSpan) => void }) {
  const press = (e: PointerEvent<HTMLElement>) => {
    const card = e.currentTarget.parentElement;
    const grid = card?.parentElement;
    if (e.button !== 0 || !card || !grid) return;
    e.preventDefault();
    const left = card.getBoundingClientRect().left;
    const style = getComputedStyle(grid);
    const column = parseFloat(style.gridTemplateColumns) || grid.clientWidth;
    const gap = parseFloat(style.columnGap) || 0;
    const widths = [column, column * 2 + gap, grid.clientWidth];
    let at = sizeOf(span);
    const move = (m: globalThis.PointerEvent) => {
      const w = m.clientX - left;
      const near = widths.reduce((best, x, i) => (Math.abs(x - w) < Math.abs(widths[best] - w) ? i : best), 0);
      if (near === at) return;
      at = near;
      card.style.gridColumn = ['auto', 'span 2', '1 / -1'][at]; // a look ahead; the drop saves it
    };
    const end = (u: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      card.style.gridColumn = '';
      if (u.type === 'pointerup' && at !== sizeOf(span)) onSize(SIZES[at].span);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  return <span className="simui-card-edge" aria-hidden onPointerDown={press} />;
}
