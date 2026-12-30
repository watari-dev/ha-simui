import { useEffect, useMemo, useRef, useState } from 'react';
import { StaticBlock, heightOf } from './BlockChrome';
import type { Block } from './types';

type Part = { wide?: Block; run: Block[] };

/** Runs of single-width cards, and wide ones. A two-wide card takes the cards after it along beside it. */
function partsOf(blocks: Block[], count: number): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.span === 1) {
      const last = out[out.length - 1];
      if (last && !last.wide) last.run.push(b); else out.push({ run: [b] });
      continue;
    }
    const part: Part = { wide: b, run: [] };
    if (b.span === 2 && count > 2) {
      let room = (heightOf(b) + 60) * (count - 2);
      while (blocks[i + 1]?.span === 1 && (!part.run.length || heightOf(blocks[i + 1]) < room)) {
        room -= heightOf(blocks[i + 1]);
        part.run.push(blocks[++i]);
      }
    }
    out.push(part);
  }
  return out;
}

const GAP = 16;

/** How many columns fit. Lines with a control need 360px; a name and a number get by with less. */
function useColumns(blocks: Block[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const least = useMemo(() => (blocks.every((b) => b.span !== 1 || b.entityIds.every((id) => /^(binary_)?sensor\./.test(id))) ? 340 : 360), [blocks]);
  return [ref, Math.max(1, Math.min(4, Math.floor((width + GAP) / (least + GAP))))] as const;
}

/**
 * A page of blocks, laid out like Home: single-width cards fill the shortest column next,
 * so a short card leaves no hole beside a long one. Wide cards take a row of their own.
 */
export function BlockGrid({ blocks }: { blocks: Block[] }) {
  const [ref, count] = useColumns(blocks);
  const parts = useMemo(() => partsOf(blocks, count), [blocks, count]);
  let drawn = 0; // the first screenful is drawn at once, the rest when it comes near
  return (
    <div ref={ref} className="simui-parts">
      {parts.map(({ wide, run }) => {
        const from = drawn;
        drawn += run.length + (wide ? 1 : 0);
        if (!wide) return <Columns key={run[0].id} blocks={run} count={count} from={from} />;
        if (!run.length) return <StaticBlock key={wide.id} block={wide} later={from > 2} />;
        return (
          <div key={wide.id} className="simui-beside" style={{ gridTemplateColumns: `minmax(0, 2fr) minmax(0, ${count - 2}fr)` }}>
            <StaticBlock block={wide} later={from > 2} />
            <Columns blocks={run} count={count - 2} from={from} />
          </div>
        );
      })}
    </div>
  );
}

function Columns({ blocks, count, from }: { blocks: Block[]; count: number; from: number }) {
  const cols = useMemo(() => {
    const out = Array.from({ length: Math.min(count, blocks.length) }, () => ({ h: 0, items: [] as { b: Block; n: number }[] }));
    blocks.forEach((b, n) => {
      const c = out.reduce((a, x) => (x.h < a.h - 8 ? x : a));
      c.items.push({ b, n });
      c.h += heightOf(b) + 24;
    });
    return out;
  }, [blocks, count]);
  return (
    <div className="sh-cols">
      {cols.map((c, i) => (
        <div key={i} className="sh-col">{c.items.map(({ b, n }) => <StaticBlock key={b.id} block={b} later={from + n >= count * 2} />)}</div>
      ))}
    </div>
  );
}
