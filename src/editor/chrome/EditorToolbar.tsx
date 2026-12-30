import { Plus, Redo2, Undo2 } from 'lucide-react';
import { useEditor } from '../store';
import '../editor.css';

/** Undo, Redo, Add and Done, in the page's own header. Changes save themselves. */
export function EditorToolbar() {
  const { active, canUndo, canRedo, undo, redo, openGallery, exit } = useEditor();
  if (!active) return null;
  return (
    <div className="simui-etb" role="toolbar" aria-label="Editing">
      <button type="button" className="simui-iconbtn-h" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (⌘Z)"><Undo2 size={17} /></button>
      <button type="button" className="simui-iconbtn-h" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (⇧⌘Z)"><Redo2 size={17} /></button>
      <button type="button" className="simui-epill is-add" onClick={openGallery} aria-label="Add a card"><Plus size={17} aria-hidden /><span>Add card</span></button>
      <button type="button" className="simui-epill is-strong" onClick={() => exit()}>Done</button>
    </div>
  );
}
