import { useMemo } from 'react';
import { ChevronRight, RotateCcw, SquarePlus } from 'lucide-react';
import { useAggregate } from '../hass/context';
import { CardGrid } from '../editor/CardGrid';
import { EditorToolbar, EmptyState } from '../editor/chrome';
import { useEditor } from '../editor/store';
import { ArrangeLines, useArranged } from '../home/ArrangeLines';
import { ArrangeTop, PutBack, RoomName } from '../home/EditHome';
import type { ArrangedRoom } from '../home/arranged';
import { Header } from '../home/Header';
import { useArrange } from '../home/useArrange';
import { useHomeModel } from '../home/useHomeModel';
import type { HomeRoom } from '../home/model';
import '../home/home.css';
import { OwnPage } from './OwnPage';
import { usePageTabs } from './pageTabs';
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
          {room.lines.length > 0 && <p className="sh-arrhint">Drag to change the order within each kind. The eye hides a device here and on Home.</p>}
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
  const { patchRoom } = useDashboard();
  const editor = useEditor();
  const model = useHomeModel();
  const { blocks, active, onEditToggle, openGallery } = useEditableSurface({ surface: { kind: 'room' }, surfaceBlocks: room.blocks });
  const { tabs, more } = usePageTabs(model, null, [{ label: 'Edit this room', onClick: onEditToggle }]);
  const lights = useMemo(() => lightIdsOf(room), [room]);
  const ids = useMemo(() => room.blocks.flatMap((b) => b.entityIds), [room]);
  const say = useAggregate((states) => summarizeRoom(room, lights, states), ids);
  const name = room.label || room.name;

  if (!active) {
    if (!model) return <div className="simui-msg is-wait">Loading your home…</div>;
    return (
      <div className="sh">
        <div className="sh-in">
          <Header model={model} title={name} say={say} back tabs={tabs} tab={null} more={more} />
          {room.custom && <OwnPage blocks={blocks} onReset={() => patchRoom(room.id, { custom: false })} />}
          {blocks.length > 0 ? <BlockGrid blocks={blocks} /> : <p className="sh-empty">Nothing in {name} yet.</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="simui-app">
      <header className="simui-head is-editing">
        <h1 className="simui-head-title">{name}</h1>
        <span className="simui-spacer" />
        {room.custom && (
          <button
            type="button"
            className="simui-iconbtn-h"
            aria-label="Go back to the standard room page"
            title="Go back to the standard room page"
            onClick={() => { editor.exit({ discard: true }); patchRoom(room.id, { custom: false }); }}
          ><RotateCcw size={16} /></button>
        )}
        <EditorToolbar />
      </header>
      <div className="simui-content simui-room">
        {blocks.length > 0 ? <CardGrid blocks={blocks} /> : <EmptyState title={`Nothing in ${name} yet`} onAddCard={openGallery} />}
      </div>
    </div>
  );
}
