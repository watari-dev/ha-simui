import { useDeferredValue, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Sheet } from '../components/Sheet';
import { useAreas, useRegistry } from '../dashboard/areas';
import { useHassSource } from '../hass/context';
import { choicesOf, KIND_NAMES, matching, numeric, stateWords, type Choice } from './pickerModel';
import { SearchField } from './SearchField';

const STEP = 60;

/** Choose devices, by room, with a search field and a few plain kinds. */
export function EntityPicker({ title, one, numbers, have = [], onPick, onClose }: {
  title: string;
  /** Pick a single one: a tap chooses it and closes. */
  one?: boolean;
  /** Only readings that are numbers, for a chart. */
  numbers?: boolean;
  /** Already on the card: shown ticked, and left alone. */
  have?: string[];
  onPick: (ids: string[]) => void;
  onClose: () => void;
}) {
  const source = useHassSource();
  const areas = useAreas();
  const registry = useRegistry();
  const states = useMemo(() => source.getStates(), [source]); // as it was on opening
  const all = useMemo(() => {
    const list = choicesOf(states, areas, registry);
    return numbers ? list.filter((c) => c.kind === 'Readings' && numeric(states[c.id])) : list;
  }, [states, areas, registry, numbers]);

  const [q, setQ] = useState('');
  const [kind, setKind] = useState<string | null>(null);
  const [everything, setEverything] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(STEP);
  const query = useDeferredValue(q);
  const found = useMemo(() => matching(all, { q: query, kind, everything }), [all, query, kind, everything]);
  const kinds = useMemo(() => { const has = new Set(all.filter((c) => c.main).map((c) => c.kind)); return KIND_NAMES.filter((k) => has.has(k)); }, [all]);
  const more = useMemo(() => (everything ? 0 : matching(all, { q: query, kind, everything: true }).length - found.length), [all, query, kind, everything, found]);

  const rooms = useMemo(() => {
    const m = new Map<string, Choice[]>();
    for (const c of found.slice(0, limit)) { const l = m.get(c.room); if (l) l.push(c); else m.set(c.room, [c]); }
    return [...m];
  }, [found, limit]);

  const tap = (id: string) => {
    if (one) { onPick([id]); onClose(); } else setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const narrow = (fn: () => void) => { fn(); setLimit(STEP); };

  return (
    <Sheet open title={title} className="is-picker" onClose={onClose}>
      <div className="simui-gal-top">
        <SearchField value={q} label="Search by name or room" onChange={(v) => narrow(() => setQ(v))} />
        {kinds.length > 1 && (
          <div className="simui-chips" role="group" aria-label="Kind of device">
            <button type="button" aria-pressed={!kind} onClick={() => narrow(() => setKind(null))}>All</button>
            {kinds.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => narrow(() => setKind(kind === k ? null : k))}>{k}</button>)}
          </div>
        )}
      </div>
      {rooms.map(([room, list]) => (
        <section key={room} className="simui-pickroom">
          <h3>{room}</h3>
          {list.map((c) => {
            const had = have.includes(c.id);
            const on = had || picked.includes(c.id);
            return (
              <button key={c.id} type="button" className="simui-choice" role={one ? undefined : 'checkbox'} aria-checked={one ? undefined : on} disabled={had} title={c.id} onClick={() => tap(c.id)}>
                <span><b>{c.name}</b><small>{had ? 'Already here' : stateWords(states[c.id])}</small></span>
                {!one && <i className={on ? 'is-on' : undefined} aria-hidden>{on && <Check size={15} strokeWidth={3} />}</i>}
              </button>
            );
          })}
        </section>
      ))}
      {found.length > limit && <button type="button" className="simui-epill simui-gal-more" onClick={() => setLimit(limit + STEP * 2)}>Show more</button>}
      {!found.length && <p className="simui-none">{q ? `Nothing called “${q}”.` : 'Nothing here.'}</p>}
      {more > 0 && <button type="button" className="simui-quiet" onClick={() => narrow(() => setEverything(true))}>Also show {more} settings and technical readings</button>}
      {!one && (
        <div className="simui-pickbar">
          <button type="button" className="simui-epill is-strong" disabled={!picked.length} onClick={() => { onPick(picked); onClose(); }}>{picked.length ? `Add ${picked.length}` : 'Add'}</button>
        </div>
      )}
    </Sheet>
  );
}
