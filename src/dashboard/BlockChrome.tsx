import { useAggregate } from '../hass/context';
import { HeroBlock } from './blocks/HeroBlock';
import { GroupBlock } from './blocks/GroupBlock';
import { ListBlock } from './blocks/ListBlock';
import { CardBlock } from './blocks/CardBlock';
import { ChartBlock } from './blocks/ChartBlock';
import { StatBlock } from './blocks/StatBlock';
import { EnergyFlow } from '../components/EnergyFlow';
import { GraphBlock } from '../graphs/GraphBlock';
import { Attention } from './Attention';
import type { Block, BlockSpan, Condition } from './types';
import { Near } from '../components/Near';
import { Turn } from '../components/Turn';

const spanClass = (s: BlockSpan): string => (s === 2 ? ' span-2' : s === 'full' ? ' span-full' : '');

export function BlockBody({ block }: { block: Block }) {
  switch (block.type) {
    case 'hero': return <HeroBlock block={block} />;
    case 'group': return <GroupBlock block={block} />;
    case 'list': return <ListBlock block={block} />;
    case 'chart': return <ChartBlock block={block} />;
    case 'card': {
      // The energy picture and the small display pieces are saved as cards with a mark in their options.
      const opts = (block as { options?: { statVariant?: string; energyFlow?: unknown; graph?: string } }).options;
      if (opts?.energyFlow) return <EnergyFlow block={block} />;
      if (opts?.graph) return <GraphBlock block={block} />;
      return opts?.statVariant ? <StatBlock block={block} /> : <CardBlock block={block} />;
    }
    case 'attention': return <Attention block={block} />;
    default: return null;
  }
}

/** About how tall a block will be, to keep its place and to balance columns. */
export function heightOf(block: Block): number {
  const o = (block as { options?: { limit?: number; energyFlow?: unknown; statVariant?: string; graph?: string } }).options;
  const head = block.title ? 30 : 0;
  if (block.type === 'chart') return head + 300;
  if (o?.energyFlow) return 340;
  if (o?.graph) return head + (o.graph === 'energy' ? 340 : o.graph === 'sources' ? 200 : 110 + Math.min(block.entityIds.length, 6) * 44);
  if (o?.statVariant || block.type === 'hero') return 140;
  const n = block.entityIds.length;
  const rows = Math.min(n, o?.limit ?? 20);
  const readings = block.entityIds.every((id) => /^(binary_)?sensor\./.test(id));
  return head + 14 + Math.max(1, rows) * (readings ? 44 : 58) + (n > rows + 1 ? 32 : 0);
}

/** A block to look at and use, without the editing marks. `later` waits until it is nearly in view. */
export function StaticBlock({ block, later }: { block: Block; later?: boolean }) {
  const visible = useAggregate((states) => {
    const cond = block.visibleWhen;
    if (!cond) return true;
    const e = states[cond.entity];
    return matchCondition(cond, e?.state, Number(e?.state));
  });
  if (!visible) return null;
  return (
    <div className={`simui-block${spanClass(block.span)}`}>
      {later ? <Near height={heightOf(block)}><BlockBody block={block} /></Near> : <Turn height={heightOf(block)}><BlockBody block={block} /></Turn>}
    </div>
  );
}

/** Whether the thing a block waits for is so right now. */
function matchCondition(cond: Condition, state: string | undefined, num: number): boolean {
  if (cond.state != null) {
    const want = Array.isArray(cond.state) ? cond.state : [cond.state];
    if (state == null || !want.includes(state)) return false;
  }
  if (cond.above != null && !(num > cond.above)) return false;
  if (cond.below != null && !(num < cond.below)) return false;
  return true;
}
