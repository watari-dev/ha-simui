import { useState } from 'react';
import { ChevronRight, GripVertical, Plus, X } from 'lucide-react';
import type { HassEntities } from '../../types';
import { friendly } from '../../util';
import { useReorder } from '../drag/useReorder';
import { EntityPicker } from '../EntityPicker';
import { stateWords } from '../pickerModel';
import type { BlockConfig } from '../types';

/** What is on a card: drag to order, tap to change one, × to take it off. */
export function DeviceList({ block, states, onAdd, onRemoveEntity, onMove, onOpen }: {
  block: BlockConfig;
  states: HassEntities;
  onAdd: (ids: string[]) => void;
  onRemoveEntity: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onOpen: (id: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const nameOf = (id: string) => block.tiles?.[id]?.name || (states[id] ? friendly(states[id]) : id);
  const drag = useReorder({ mode: 'list', nameOf, onMove });
  return (
    <div className="simui-field">
      <span>On this card</span>
      <div ref={drag.box} className="simui-devs" role="list">
        {block.entityIds.map((id) => (
          <div key={id} data-move={id} role="listitem" className="simui-dev">
            <button type="button" className="simui-ebtn is-grip" aria-label={`Move ${nameOf(id)}`} title="Drag, or use the arrow keys" {...drag.grip}><GripVertical size={16} /></button>
            <button type="button" className="simui-dev-name" title={id} onClick={() => onOpen(id)}>
              <span><b>{nameOf(id)}</b><small>{stateWords(states[id])}</small></span><ChevronRight size={16} aria-hidden />
            </button>
            <button type="button" className="simui-ebtn" aria-label={`Take ${nameOf(id)} off this card`} onClick={() => onRemoveEntity(id)}><X size={16} /></button>
          </div>
        ))}
      </div>
      {drag.said}
      <button type="button" className="simui-epill" onClick={() => setPicking(true)}><Plus size={16} aria-hidden />Add devices</button>
      {picking && <EntityPicker title="Add devices" have={block.entityIds} onPick={onAdd} onClose={() => setPicking(false)} />}
    </div>
  );
}

/** One device, for cards that only hold one. */
export function DeviceChoice({ id, label, title, empty, states, numbers, onPick, onClear }: {
  id: string | undefined;
  label: string;
  /** Heading of the picker. */
  title: string;
  empty: string;
  states: HassEntities;
  numbers?: boolean;
  onPick: (id: string) => void;
  onClear?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const e = id ? states[id] : undefined;
  return (
    <div className="simui-field">
      <span>{label}</span>
      <div className="simui-dev">
        <button type="button" className="simui-dev-name is-first" title={id} onClick={() => setPicking(true)}>
          <span><b>{id ? (e ? friendly(e) : id) : empty}</b>{id && <small>{stateWords(e)}</small>}</span><ChevronRight size={16} aria-hidden />
        </button>
        {id && onClear && <button type="button" className="simui-ebtn" aria-label={`Clear ${label.toLowerCase()}`} onClick={onClear}><X size={16} /></button>}
      </div>
      {picking && <EntityPicker title={title} one numbers={numbers} onPick={([x]) => onPick(x)} onClose={() => setPicking(false)} />}
    </div>
  );
}
