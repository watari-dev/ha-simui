import { useMemo, useState } from 'react';
import { useAreas, useRegistry } from '../dashboard/areas';
import { useDashboard } from '../dashboard/store';
import { useEntityKeys, useHassSource } from '../hass/context';
import { CardGallery } from './CardGallery';
import { OnboardingHint } from './chrome/OnboardingHint';
import { Inspector } from './Inspector';
import { buildPreviewContext } from './samples';
import { useEditor } from './store';
import { TemplateGallery } from './templates/TemplateGallery';
import type { PreviewContext } from './types';
import './editor.css';

const SEEN = 'simui:editor:onboarded';
const seen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };

/** What opens over a page while its cards are edited: the gallery, ready-made pages, settings. */
export function EditorOverlay() {
  const { active, stage } = useEditor();
  return active && stage === 'cards' ? <Panels /> : null;
}

function Panels() {
  const editor = useEditor();
  const { route } = useDashboard();
  const source = useHassSource();
  const areas = useAreas();
  const registry = useRegistry();
  useEntityKeys(); // a device that comes or goes redraws the settings; a new value does not
  const [tip, setTip] = useState(() => !seen());
  const states = source.getStates();
  const { panel, selection, dirtyBlocks } = editor;
  const block = selection.kind === 'none' ? undefined : dirtyBlocks.find((b) => b.id === selection.blockId);
  // Fixed while the gallery is open, so its pictures stay as they are.
  const preview = useMemo<PreviewContext | null>(
    () => (panel === 'gallery' ? buildPreviewContext(source.getStates(), registry, areas, dirtyBlocks.flatMap((b) => b.entityIds)) : null),
    [panel === 'gallery', registry, areas], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (preview) {
    return (
      <CardGallery
        preview={preview}
        onPick={(b) => { editor.insertBlock(b); editor.openInspector(); }}
        onTemplates={route.kind === 'room' ? undefined : editor.openTemplates}
        onClose={editor.closePanel}
      />
    );
  }
  if (panel === 'templates') {
    return <TemplateGallery replaces={dirtyBlocks.length > 0} onPick={editor.replaceBlocks} onClose={editor.closePanel} />;
  }
  if (panel === 'inspector' && block) {
    const id = block.id;
    return (
      <Inspector
        block={block}
        entityId={selection.kind === 'tile' ? selection.entityId : undefined}
        states={states}
        onChange={(patch) => editor.updateBlock(id, patch)}
        onTile={(entityId, patch) => editor.updateTile(id, entityId, patch)}
        onAdd={(ids) => editor.addEntities(id, ids)}
        onRemove={() => editor.removeBlock(id)}
        onRemoveEntity={(entityId) => editor.removeEntity(id, entityId)}
        onMove={(from, to) => editor.moveEntity(id, from, to)}
        onOpen={(entityId) => editor.selectTile(id, entityId)}
        onBack={() => editor.selectBlock(id)}
        onCopy={() => editor.duplicateBlock(id)}
        onClose={() => { editor.closePanel(); editor.clearSelection(); }}
      />
    );
  }
  return tip && dirtyBlocks.length > 0
    ? <OnboardingHint onDismiss={() => { try { localStorage.setItem(SEEN, '1'); } catch { /* shown again next time */ } setTip(false); }} />
    : null;
}
