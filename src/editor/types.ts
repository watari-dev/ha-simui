// What the editor saves on a card, and the editor's own state and actions.
import type { Block, BlockSpan, BlockType, ChartAxis, ChartSeries, ChartSpec, Condition, GraphKind, GroupAxis, LeafTile, ListSource } from '../dashboard/types';
import type { HassEntities } from '../types';

export type { Block, BlockSpan, BlockType, ChartAxis, ChartSeries, ChartSpec, Condition, GroupAxis, LeafTile, ListSource };

/** A colour by its job, never a raw value. */
export type ColorToken =
  | 'warm' | 'cool' | 'accent' | 'warn' | 'up' | 'down' | 'primary' | 'none'
  | 'violet' | 'cyan' | 'pink' | 'green' | 'teal' | 'slate';

export type StateBit = 'state' | 'last_changed' | 'last_updated' | string;

export type TileFeature =
  | { type: 'cover-open-close' }
  | { type: 'climate-hvac-modes'; modes: string[]; style?: 'icons' | 'dropdown' }
  | { type: 'climate-fan-modes'; style?: 'dropdown' }
  | { type: 'target-temperature' }
  | { type: 'fan-speed' }
  | { type: 'fan-oscillate' }
  | { type: 'lock-commands' }
  | { type: 'alarm-modes'; modes: string[] };

/** What a tap or a hold does. */
export type HassAction =
  | { action: 'navigate'; path: string }
  | { action: 'url'; url: string }
  | { action: 'call-service'; service: string; target?: object; data?: object }
  | { action: 'toggle' }
  | { action: 'more-info' }
  | { action: 'none' };

/** A missing entry means the usual thing happens. Never save a default. */
export interface ActionMap {
  tap?: HassAction;
  iconTap?: HassAction;
  hold?: HassAction;
  doubleTap?: HassAction;
}

/** What a person changed about one device on a card. Nothing set means the usual. */
export interface TileConfig {
  name?: string;
  /** A name from `components/icons`. */
  icon?: string;
  actions?: ActionMap;
  // Saved by older versions. Nothing draws them, so the editor no longer offers them,
  // but a saved page may still carry them.
  color?: ColorToken;
  features?: TileFeature[];
  stateContent?: StateBit[];
  hideState?: boolean;
  orientation?: 'horizontal' | 'vertical';
}

/** A card as it is saved: a `Block` plus the changes made to single devices on it. */
export interface BlockConfig extends Block {
  tiles?: Record<string, TileConfig>;
  actions?: ActionMap;
  /** Settings of the number, gauge, heading and line cards (`blocks/StatBlock.tsx`). */
  options?: BlockOptions;
}

export interface BlockOptions {
  statVariant?: 'stat' | 'gauge' | 'label' | 'divider';
  cardType?: string;
  label?: string;
  sublabel?: string;
  icon?: string;
  spacer?: boolean;
  noRule?: boolean;
  /** The energy picture, and the reading behind each part of it. */
  energyFlow?: boolean;
  /** A ready-made graph. The energy ones use the readings below too. */
  graph?: GraphKind;
  solar?: string;
  load?: string;
  grid?: string;
  battery?: string;
  batterySoc?: string;
}

/** One kind of card in the gallery. */
export interface CardKind {
  id: string;
  type: BlockType;
  /** The heading it stands under in the gallery. */
  group: string;
  label: string;
  description: string;
  icon: string;
  /** How many devices a new one starts with. */
  seeds: number;
  /** Kinds of device it suits. Leave out for any. */
  domains?: string[];
  /** Needs readings that are numbers. */
  numeric?: boolean;
  /** Only these kinds of sensor. */
  classes?: string[];
  make: (seed: string[], states: HassEntities) => BlockConfig;
}

export type Selection =
  | { kind: 'none' }
  | { kind: 'block'; blockId: string }
  | { kind: 'tile'; blockId: string; entityId: string };

export type EditorPanel = 'none' | 'gallery' | 'inspector' | 'templates';

export interface EditorSnapshot {
  blocks: BlockConfig[];
  selection: Selection;
}

export interface EditorState {
  active: boolean;
  /** A room is first arranged by its lines; the cards come after "Add your own cards". */
  stage: 'lines' | 'cards';
  /** The working copy of the page's cards, shown while editing. */
  dirtyBlocks: BlockConfig[];
  selection: Selection;
  panel: EditorPanel;
  canUndo: boolean;
  canRedo: boolean;
}

export interface EditorActions {
  /** `onUnchanged` runs at Done when nothing was changed: put things back as they were. */
  enter: (opts?: { onUnchanged?: () => void }) => void;
  exit: (opts?: { discard?: boolean }) => void;
  openCards: () => void;
  selectBlock: (blockId: string) => void;
  selectTile: (blockId: string, entityId: string) => void;
  clearSelection: () => void;
  openGallery: () => void;
  openInspector: () => void;
  openTemplates: () => void;
  closePanel: () => void;
  /** One layer back: a device to its card, then the settings away. */
  stepBack: () => void;
  insertBlock: (block: BlockConfig, index?: number) => void;
  replaceBlocks: (blocks: BlockConfig[]) => void;
  updateBlock: (blockId: string, patch: Partial<BlockConfig>) => void;
  updateTile: (blockId: string, entityId: string, patch: Partial<TileConfig>) => void;
  addEntities: (blockId: string, entityIds: string[]) => void;
  removeEntity: (blockId: string, entityId: string) => void;
  moveEntity: (blockId: string, from: number, to: number) => void;
  moveBlock: (fromIndex: number, toIndex: number) => void;
  resizeBlock: (blockId: string, span: BlockSpan) => void;
  removeBlock: (blockId: string) => void;
  duplicateBlock: (blockId: string) => void;
  copyBlock: (blockId: string) => void;
  pasteBlock: () => void;
  undo: () => void;
  redo: () => void;
}

/** The home as it was when a gallery opened: enough for a small true preview. */
export interface PreviewContext {
  states: HassEntities;
  sample: (kind: CardKind) => string[];
}
