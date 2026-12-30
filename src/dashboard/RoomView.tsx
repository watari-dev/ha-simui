import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Pencil, RotateCcw, SquarePlus } from 'lucide-react';
import { useAggregate } from '../hass/context';
import { CardGrid } from '../editor/CardGrid';
import { EditorToolbar, EmptyState } from '../editor/chrome';
import { useEditor } from '../editor/store';
import { ArrangeLines, useArranged } from '../home/ArrangeLines';
import { ArrangeTop, PutBack, RoomName } from '../home/EditHome';
import type { ArrangedRoom } from '../home/arranged';
import { useArrange } from '../home/useArrange';
import { useHomeModel } from '../home/useHomeModel';
import type { HomeRoom } from '../home/model';
import { useDashboard } from './store';
import { useEditableSurface } from './useEditableSurface';
import { BlockGrid } from './BlockGrid';
import { lightIdsOf, summarizeRoom } from './summary';
import type { Room } from './types';

/**
 * A room being edited, or a room whose page is made of the owner's own cards. Editing starts
 * with the same lines the person was looking at; cards are one step further.
 */
export function RoomView({ room }: { room: Room }) {
  const editor = useEditor();
  const model = useHomeModel();
  const home = model?.floors.flatMap((f) => f.rooms).find((r) => r.id === room.id);
  if (editor.active && editor.stage === 'lines' && home) return <RoomLines room={home} saved={room} />;
  return <RoomCards room={room} />;
}

function RoomLines({ room: plain, saved }: { room: HomeRoom; saved: ArrangedRoom }) {
  const editor = useEditor();
  const arrange = useArrange();
  const room = useArranged(plain, saved);
  return (
    <div className="sh">
      <div className="sh-in">
        <div className="sh-edit">
          <ArrangeTop title={`Arrange ${room.name}`} arrange={arrange} onDone={() => editor.exit()} />
          <RoomName room={room} arrange={arrange} />
          {room.lines.length > 0 && <p className="sh-arrhint">Drag to change the order. The eye hides a device here and on Home.</p>}
          <ArrangeLines room={room} arrange={arrange} everything />
          <PutBack room={room} saved={saved} arrange={arrange} />
          <button type="button" className="sh-arrmore" onClick={editor.openCards}>
            <SquarePlus size={20} aria-hidden />
            <span><b>Add your own cards</b><small>Build this room’s page yourself, with charts and groups. You can go back at any time.</small></span>
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

function RoomCards({ room }: { room: ArrangedRoom }) {
  const { goHome, patchRoom } = useDashboard();
  const editor = useEditor();
  const { blocks, active, onEditToggle, onBack, openGallery } = useEditableSurface({ surface: { kind: 'room' }, surfaceBlocks: room.blocks });
  const name = room.label || room.name;
  return (
    <div className="simui-app">
      <header className={`simui-head${active ? ' is-editing' : ''}`}>
        {!active && <button type="button" className="simui-back" onClick={() => onBack(goHome)} aria-label="Back to Home"><ChevronLeft size={18} /></button>}
        <h1 className="simui-head-title">{name}</h1>
        {!active && <RoomGlance room={room} />}
        <span className="simui-spacer" />
        {active && room.custom && (
          <button
            type="button"
            className="simui-iconbtn-h"
            aria-label="Go back to the standard room page"
            title="Go back to the standard room page"
            onClick={() => { editor.exit({ discard: true }); patchRoom(room.id, { custom: false }); }}
          ><RotateCcw size={16} /></button>
        )}
        {active ? <EditorToolbar /> : (
          <button type="button" className="simui-iconbtn-h" onClick={onEditToggle} aria-label="Edit this room"><Pencil size={16} /></button>
        )}
      </header>
      <div className="simui-content simui-room">
        {active && blocks.length > 0 && <CardGrid blocks={blocks} />}
        {active && !blocks.length && <EmptyState title={`Nothing in ${name} yet`} onAddCard={openGallery} />}
        {!active && blocks.length > 0 && <BlockGrid blocks={blocks} />}
        {!active && !blocks.length && <div className="simui-msg">Nothing in {name} yet.</div>}
      </div>
    </div>
  );
}

function RoomGlance({ room }: { room: Room }) {
  const lights = useMemo(() => lightIdsOf(room), [room]);
  const ids = useMemo(() => room.blocks.flatMap((b) => b.entityIds), [room]);
  const summary = useAggregate((states) => summarizeRoom(room, lights, states), ids);
  return summary ? <span className="simui-head-glance num">{summary}</span> : null;
}
