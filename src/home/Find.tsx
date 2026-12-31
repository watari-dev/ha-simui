import { useId, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { Search } from 'lucide-react';
import { useDashboard } from '../dashboard/store';
import { find, type Found } from './search';
import { sheetId } from './homeContext';
import { KindIcon } from './kindIcon';
import type { HomeModel } from './model';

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
  const found = useMemo(() => find(model, pages, typed), [model, pages, typed]);

  const go = (f: Found) => {
    setTyped('');
    if (f.kind === 'room') openRoom(f.id);
    else if (f.kind === 'page') openCategory(f.id);
    else openSheet(f.line.kind === 'energy' ? f.line.ids[0] : sheetId(f.line));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAt((n) => Math.max(0, Math.min(found.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && found[at]) {
      e.preventDefault();
      go(found[at]);
      // A sheet gives the keyboard back to the box when it closes.
      if (found[at].kind !== 'device') e.currentTarget.blur();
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
          placeholder="Find a room or device"
          value={typed}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(e) => { setTyped(e.target.value); setAt(0); }}
          onKeyDown={onKeyDown}
        />
        {hint && !typed && <kbd aria-hidden>{hint}</kbd>}
      </label>
      {/* Kept while somebody types, so it is where it was afterwards. */}
      {children && <div className="sh-findrest" hidden={!!typed.trim()}>{children}</div>}
      {typed.trim() && (
        <div className="sh-found" id={id} role="listbox" aria-label="Found">
          {!found.length && <p className="sh-quiet" role="status">Nothing called “{typed.trim()}”.</p>}
          {found.map((f, i) => (
            <button key={f.key} id={`${id}-${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} onPointerMove={() => setAt(i)} onClick={() => go(f)}>
              <KindIcon kind={f.kind === 'device' ? f.line.kind : f.kind} />
              <span><b>{f.name}</b><small>{f.note}</small></span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
