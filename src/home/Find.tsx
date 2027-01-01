import { startTransition, useEffect, useId, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { Check, Search } from 'lucide-react';
import { useAggregate, useCallService, useHassSource } from '../hass/context';
import { lightsOf, roomsOf } from './now';
import { atOnce, ordersOf, shutBy, shutSays, subjectOf, type Order } from './orders';
import { useDashboard } from '../dashboard/store';
import { afterFrame } from '../inTurn';
import { entriesOf, find, type Found } from './search';
import { sheetId } from './homeContext';
import { KindIcon } from './kindIcon';
import type { HomeModel } from './model';

const SAYS = { busy: 'Working on it', done: 'Done', partly: 'Not all of them did it', failed: 'Did not work' };
/** How long a garage door may take before we say that it is not shut. */
const SHUTS_IN = 30_000;
const NONE: string[] = [];

/** The box, its results and what choosing one does. `children` shows while nothing is typed. */
export function Find({ model, pages, input, hint, sheet, children }: {
  model: HomeModel;
  pages: { id: string; name: string }[];
  input?: RefObject<HTMLInputElement | null>;
  /** The key that gets here, on a computer. */
  hint?: string;
  /** In a sheet: ready to type, and Escape closes the sheet. */
  sheet?: boolean;
  children?: React.ReactNode;
}) {
  const { openRoom, openCategory, openSheet } = useDashboard();
  const [typed, setTyped] = useState('');
  const [at, setAt] = useState(0);
  const id = useId();
  // The letter shows at once, what it finds a frame later.
  const [asked, setAsked] = useState('');
  if (!typed && asked) setAsked('');
  useEffect(() => (asked === typed ? undefined : afterFrame(() => startTransition(() => setAsked(typed)))), [typed, asked]);
  const source = useHassSource();
  const call = useCallService();
  const look = (words: string): (Order | Found)[] => {
    const all = [...ordersOf(model, words, source.getStates()), ...find(model, pages, words)];
    return all.length ? all : find(model, pages, subjectOf(words));
  };
  const found = useMemo(() => look(asked), [model, pages, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  /** How the last order went. Typing anything else forgets it. */
  const [said, setSaid] = useState<{ of: string; is: keyof typeof SAYS; shuts: string[]; late?: boolean } | null>(null);
  const shuts = said?.shuts ?? NONE;
  // A door has the last word about itself: told to lock is not locked.
  const doors = useAggregate((s) => (shuts.length ? shutSays(shuts, s, !!said?.late || said?.is === 'partly' || said?.is === 'failed') : ''), shuts);
  const went = !said ? '' : said.is === 'busy' ? SAYS.busy : doors ? SAYS[doors as keyof typeof SAYS] ?? doors : SAYS[said.is];
  useEffect(() => {
    if (!said || said.late || !said.shuts.length) return;
    const t = window.setTimeout(() => setSaid((now) => (now === said ? { ...now, late: true } : now)), SHUTS_IN);
    return () => window.clearTimeout(t);
  }, [said]);
  // A room of this home, so the first try works.
  const hintRoom = useMemo(() => roomsOf(model).find((r) => r.name.length <= 11 && lightsOf(r).length)?.name.toLowerCase(), [model]);

  const go = (f: Order | Found) => {
    if (f.kind === 'do') {
      if (said?.is === 'busy') return;
      // The words stay, so the answer has a place, and the next order can be typed over them.
      const now = source.getStates();
      const list = f.run(now);
      const mine = { of: f.key, is: 'busy' as const, shuts: shutBy(list, now) };
      setSaid(mine);
      const calls = atOnce(list);
      const many = calls.reduce((n, c) => n + c[1].length, 0) > 1;
      void Promise.allSettled(calls.map(async ([service, ids, data]) => {
        const [domain, name] = service.split('.');
        await call(domain, name, data, { entity_id: ids });
      })).then((all) => {
        const is = all.every((r) => r.status === 'fulfilled') ? 'done' : many ? 'partly' : 'failed';
        setSaid((was) => (was === mine ? { ...mine, is } : was));
      });
      return;
    }
    setTyped('');
    if (f.kind === 'room') openRoom(f.id);
    else if (f.kind === 'page') openCategory(f.id);
    else if (f.kind === 'reading') openSheet(f.id);
    else openSheet(f.line.kind === 'energy' ? f.line.ids[0] : sheetId(f.line));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAt((n) => Math.max(0, Math.min(found.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter') {
      // What is typed now, even when the list is a letter behind.
      const f = (asked === typed ? found : look(typed))[at];
      if (!f) return;
      e.preventDefault();
      go(f);
      if (f.kind === 'do') e.currentTarget.select();
      // A sheet gives the keyboard back to the box when it closes.
      if (f.kind === 'room' || f.kind === 'page') e.currentTarget.blur();
    } else if (e.key === 'Escape' && (typed || !sheet)) {
      e.stopPropagation();
      setTyped('');
      e.currentTarget.blur();
    }
  };

  return (
    <>
      <label className="sh-find">
        <Search size={17} aria-hidden />
        <input
          ref={input}
          type="text"
          data-autofocus={sheet || undefined}
          role="combobox"
          aria-label="Find a room or device"
          aria-expanded={!!typed}
          aria-controls={id}
          aria-activedescendant={typed && found[at] ? `${id}-${at}` : undefined}
          placeholder={hintRoom ? `Find, or “${hintRoom} off”` : 'Find a room or device'}
          value={typed}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(e) => { setTyped(e.target.value); setAt(0); setSaid(null); }}
          onFocus={() => { entriesOf(model, pages); }}
          onKeyDown={onKeyDown}
        />
        {hint && !typed && <kbd aria-hidden>{hint}</kbd>}
      </label>
      {/* Kept while somebody types, so it is where it was afterwards. */}
      {children && <div className="sh-findrest" hidden={!!asked.trim()}>{children}</div>}
      {asked.trim() && (
        <div className="sh-found" id={id} role="listbox" aria-label="Found">
          {went && went !== SAYS.busy && <span className="simui-sr-only" role="status">{went}</span>}
          {!found.length && <p className="sh-quiet" role="status">Nothing called “{asked.trim()}”.</p>}
          {found.map((f, i) => (
            <button key={f.key} id={`${id}-${i}`} type="button" role="option" className={f.kind === 'do' ? 'is-order' : undefined} aria-selected={i === at} tabIndex={-1} onPointerMove={() => setAt(i)} onClick={() => go(f)}>
              {said?.of === f.key && went === SAYS.done ? <Check size={17} strokeWidth={2.4} aria-hidden /> : <KindIcon kind={f.kind === 'device' ? f.line.kind : f.kind} />}
              <span><b>{f.name}</b><small>{said?.of === f.key ? went : f.note}</small></span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
