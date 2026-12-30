// How Home's cards, a room and a category page agree on editing. A room edits its own cards.
// Home and a category first take a copy of what they show, and edit the copy.

import type { Block } from './types';
import { useDashboard } from './store';
import { useEditor } from '../editor/store';

export type EditableSurface = { kind: 'category'; id: string } | { kind: 'room' } | { kind: 'home' };

export interface EditableSurfaceController {
  /** What to draw: the working copy while editing, else the saved copy, else the live page. */
  blocks: Block[];
  active: boolean;
  onEditToggle: () => void;
  /** Drop the copy and show the ready-made page again. A room has none. */
  onReset?: () => void;
  onBack: (goBack: () => void) => void;
  moveBlock: (from: number, to: number) => void;
  openGallery: () => void;
  openTemplates: () => void;
}

export function useEditableSurface({ surface, surfaceBlocks, override }: {
  surface: EditableSurface;
  surfaceBlocks: Block[];
  override?: Block[];
}): EditableSurfaceController {
  const { setEditing, createOverride, resetOverride, createHomeOverride, resetHomeOverride } = useDashboard();
  const editor = useEditor();

  const copy = surface.kind === 'category' ? () => createOverride(surface.id, surfaceBlocks) : () => createHomeOverride(surfaceBlocks);
  const drop = surface.kind === 'category' ? () => resetOverride(surface.id) : resetHomeOverride;
  const fresh = surface.kind !== 'room' && !override;

  return {
    blocks: editor.active ? editor.dirtyBlocks : override ?? surfaceBlocks,
    active: editor.active,
    onEditToggle: () => {
      if (editor.active) return editor.exit();
      if (fresh) copy();
      setEditing(true);
      // Looking is not changing: Done without an edit leaves the page as it was.
      editor.enter({ onUnchanged: fresh ? drop : undefined });
    },
    onReset: surface.kind === 'room' ? undefined : () => { editor.exit({ discard: true }); drop(); },
    onBack: (goBack) => { if (editor.active) editor.exit(); goBack(); },
    moveBlock: editor.moveBlock,
    openGallery: editor.openGallery,
    openTemplates: editor.openTemplates,
  };
}
