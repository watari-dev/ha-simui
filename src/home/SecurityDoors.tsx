import { useMemo, useState } from 'react';
import { useAggregate } from '../hass/context';
import { PlacedRow } from './PlacedRow';
import type { HomeModel } from './model';
import { idsOf, openness, placed } from './now';

/** Every way into the house on one card: what you can lock or close, what is open, and the rest on request. */
export function SecurityDoors({ model }: { model: HomeModel }) {
  const [every, setEvery] = useState(false);
  // What you can press comes first, and stays there.
  const all = useMemo(() => (['lock', 'garage', 'contact'] as const).flatMap((k) => placed(model, [k], 'all')), [model]);
  const ids = useMemo(() => idsOf(all), [all]);
  const at = useAggregate((s) => all.map((p) => openness(p, s)).join(''), ids);
  if (!all.length) return null;
  // In a home without locks, or with two doors in all, hiding the shut ones hides everything.
  const always = (i: number) => every || all[i].line.kind !== 'contact' || at[i] !== '9' || all.length < 4;
  const shown = all.map((_, i) => i).filter(always);
  const left = all.length - shown.length;
  return (
    <section className="sh-room sh-doors">
      <h2><b>Doors and windows</b></h2>
      <div className="sh-card sh-house">
        {shown.map((i) => <PlacedRow key={all[i].line.key} p={all[i]} />)}
        {(left > 0 || every) && (
          <button type="button" className="sh-quiet" aria-expanded={every} onClick={() => setEvery(!every)}>
            {every ? 'Show fewer' : `${left} ${shown.length ? 'more ' : ''}${left === 1 ? 'is' : 'are'} shut`}
          </button>
        )}
      </div>
    </section>
  );
}
