import { useEffect, useMemo, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { CardGrid } from '../editor/CardGrid';
import { EditorToolbar, EmptyState } from '../editor/chrome';
import { useAggregate, useHassSource, useEntityKeys } from '../hass/context';
import { Header } from '../home/Header';
import { watched } from '../home/model';
import { lightsOf, tabSay } from '../home/now';
import { AllOff } from '../home/useAllOff';
import { useHomeModel } from '../home/useHomeModel';
import '../home/home.css';
import { useAreas, useRegistry } from './areas';
import { BlockGrid } from './BlockGrid';
import { OwnPage } from './OwnPage';
import { pageName, usePageTabs } from './pageTabs';
import { tabBlocks } from './presets/fromHome';
import { getPreset, type Surface } from './presets/index';
import { buildScenes } from './presets/scenes';
import { useDashboard } from './store';
import { SurfaceStrip } from './SurfaceStrip';
import { useEditableSurface } from './useEditableSurface';

const EMPTY: Record<string, string> = {
  power: 'No energy sensors yet. Add one in Home Assistant and it shows here.',
  sensors: 'No sensors yet. Add one in Home Assistant and it shows here.',
  scenes: 'No scenes yet. Make one in Home Assistant and it shows here.',
  server: 'No servers yet. Add one in Home Assistant and it shows here.',
};

/** Tabs that start their own page from the lines they had. Security has a ready-made page of its own. */
const AS_ON_HOME = new Set(['lights', 'climate', 'media']);

/**
 * Energy, Sensors, Scenes, System, and any tab somebody customised. The page is made fresh
 * from what the home has. Editing keeps a copy of it, and "Reset" goes back to the fresh one.
 */
export function CategoryView({ categoryId, startEditing }: { categoryId: string; startEditing?: boolean }) {
  const source = useHassSource();
  const keys = useEntityKeys();
  const areas = useAreas();
  const registry = useRegistry();
  const model = useHomeModel();
  const { config } = useDashboard();
  const ready = !!areas && !!registry && !!model;

  // Made again only when devices come or go. Every block follows its own values.
  const surface = useMemo<Surface>(() => {
    if (!ready) return { blocks: [] };
    const ctx = { states: source.getStates(), areas, registry, asks: source.asks };
    if (categoryId === 'scenes') return buildScenes(ctx);
    const made = getPreset(categoryId)?.build(ctx) ?? { blocks: [] };
    return AS_ON_HOME.has(categoryId) ? { ...made, blocks: tabBlocks(model, categoryId) } : made;
  }, [categoryId, keys, areas, registry, model]); // eslint-disable-line react-hooks/exhaustive-deps

  const override = config?.overrides?.[`category:${categoryId}`];
  const { blocks, active, onEditToggle, onReset, openGallery, openTemplates } = useEditableSurface({
    surface: { kind: 'category', id: categoryId },
    surfaceBlocks: surface.blocks,
    override: override?.blocks,
  });
  const { tabs, more } = usePageTabs(model, categoryId, [{ label: 'Customise this page', onClick: onEditToggle }]);
  const name = pageName(categoryId);
  // The same sentence, and the same "All off", as on the automatic page.
  const rooms = useMemo(() => (model && AS_ON_HOME.has(categoryId) ? model.floors.flatMap((f) => f.rooms) : []), [model, categoryId]);
  const lights = useMemo(() => rooms.filter((r) => !r.aside).flatMap(lightsOf), [rooms]);
  const said = useAggregate((s) => (rooms.length ? tabSay(categoryId, model!, s) : ''), useMemo(() => [...(rooms.length ? model!.house : []), ...rooms.flatMap((r) => r.lines)].flatMap(watched), [rooms, model]));

  // Opened from "Customise this page": go straight to editing, once the home is known.
  const begun = useRef(false);
  useEffect(() => {
    if (!startEditing || begun.current || !ready || active) return;
    begun.current = true;
    onEditToggle();
  }, [startEditing, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) {
    if (!model) return <div className="simui-msg is-wait">Loading your home…</div>;
    return (
      <div className="sh">
        <div className="sh-in">
          <Header model={model} title={name} say={said || undefined} tabs={tabs} tab={categoryId} more={more} action={categoryId === 'lights' && <AllOff lines={lights} />} />
          {override && onReset && <OwnPage blocks={blocks} onReset={onReset} />}
          {!AS_ON_HOME.has(categoryId) && surface.statusStrip && <SurfaceStrip pills={surface.statusStrip} />}
          {blocks.length > 0 ? <BlockGrid blocks={blocks} />
            : ready && <p className="sh-empty">{override ? 'This page is empty. Use More, then Customise this page, to add cards.' : EMPTY[categoryId] ?? `Nothing in ${name} yet.`}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="simui-app">
      <header className="simui-head is-editing">
        <span className="simui-head-title">{name}</span>
        <span className="simui-spacer" />
        {override && onReset && (
          <button type="button" className="simui-iconbtn-h" onClick={onReset} aria-label="Go back to the ready-made page" title="Go back to the ready-made page"><RotateCcw size={15} /></button>
        )}
        <EditorToolbar />
      </header>
      <div className="simui-content">
        {blocks.length ? (
          <CardGrid blocks={blocks} />
        ) : <EmptyState title={`${name} is empty`} onAddCard={() => openGallery()} onPickTemplate={() => openTemplates()} />}
      </div>
    </div>
  );
}
