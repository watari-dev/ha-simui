import { useMemo, useState } from 'react';
import { useEditorOptional } from '../editor/store';
import { useAggregate, useHassSource } from '../hass/context';
import { isDead } from '../home/status';
import type { HassEntity } from '../types';
import type { Block } from './types';
import { RowList, Section } from './RowList';
import { attentionIds, canMatter } from './rows/words';

export interface AttentionOptions {
  /** One more line for the ones that went quiet. */
  offline?: boolean;
  /** Only things that are down, or only things that are on. Such a card leaves when there are none. */
  when?: 'down' | 'on';
}

const isDown = (e: HassEntity) => e.state === (e.attributes.device_class === 'problem' ? 'on' : 'off');

/** What needs a look, out of everything the block watches: danger first, then open things, then low batteries. */
export function Attention({ block }: { block: Block }) {
  const ids = block.entityIds;
  const { offline, when } = (block as { options?: AttentionOptions }).options ?? {};
  const source = useHassSource();
  const editing = useEditorOptional()?.active;
  // A sensor's kind does not change, so most of a big home can be left out of the live check.
  const watched = useMemo(() => {
    if (when) return ids;
    const s = source.getStates();
    return ids.filter((id) => s[id] && canMatter(s[id]));
  }, [ids, when, source]);
  const bad = useAggregate(
    (s) => (when ? watched.filter((id) => s[id] && (when === 'down' ? isDown(s[id]) : s[id].state === 'on')) : attentionIds(s, watched)).join(),
    watched,
  );
  const quiet = useMemo(() => (offline ? ids : []), [offline, ids]);
  const gone = useAggregate((s) => quiet.filter((id) => s[id] && isDead(s[id])).join(), quiet);
  const badIds = useMemo(() => (bad ? bad.split(',') : []), [bad]);
  const goneIds = useMemo(() => (gone ? gone.split(',') : []), [gone]);
  const [open, setOpen] = useState(false);
  if (when && !badIds.length && !editing) return null;
  return (
    <Section title={block.title ?? 'Needs attention'}>
      {badIds.length ? <RowList ids={badIds} limit={6} wide lines careful={!!when} /> : <p className="sh-quiet">Nothing needs attention.</p>}
      {goneIds.length > 0 && (
        <button type="button" className="sh-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} {goneIds.length} offline</button>
      )}
      {open && goneIds.length > 0 && <RowList ids={goneIds} limit={12} wide />}
    </Section>
  );
}
