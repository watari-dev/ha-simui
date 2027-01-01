import { useMemo } from 'react';
import { useAggregate, useHassSource } from '../hass/context';
import { leavesOf } from '../home/curate';
import { SureButton } from './rows/controls';
import type { Block } from './types';

/**
 * A page somebody arranged stays as it was, while the home changes under it: it keeps devices that
 * are gone, and misses the new ones. This says so, and offers the page simUI makes by itself.
 */
export function OwnPage({ blocks, cards, onReset }: {
  blocks: Block[];
  /** The cards somebody put under Home, and not a whole page. */
  cards?: boolean;
  onReset: () => void;
}) {
  const source = useHassSource();
  const ids = useMemo(() => [...new Set(blocks.flatMap((b) => b.entityIds).filter((id) => id.includes('.') && !id.startsWith('category.')))], [blocks]);
  const gone = useAggregate((s) => ids.filter((id) => !s[id]).length, ids);
  // The same lamp on its own and in a group beside it: made before simUI sorted that out.
  const twice = useMemo(() => {
    const seen = new Set(ids);
    return ids.filter((id) => leavesOf(id, source.getStates()).some((x) => x !== id && seen.has(x))).length;
  }, [ids, source]);
  const old = gone > 0 || twice > 1;
  const why = gone ? `${gone === 1 ? 'one device is' : `${gone} devices are`} no longer in Home Assistant` : 'some devices are on it twice';
  if (cards && !old) return null;
  return (
    <div className={`sh-own${old ? ' is-old' : ''}`}>
      <p>{cards ? `Some of these cards are old: ${why}.` : old ? `This page was arranged by hand a while ago: ${why}.` : 'This page was arranged by hand.'}</p>
      <SureButton label={cards ? 'Remove your cards' : 'Use the automatic page'} name="" onSure={onReset} />
    </div>
  );
}
