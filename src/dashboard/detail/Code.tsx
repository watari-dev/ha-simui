import { useEffect, useRef, type RefObject } from 'react';
import { Delete } from 'lucide-react';

// Codes for locks and alarms. A code lives only inside the input element: not in React state,
// not in a cache, not in a log. Taking it empties the box; so do closing the sheet, hiding
// the page and a minute without a key.

const FORGET = 60_000;

export type CodeKind = 'digits' | 'text';

/** An alarm says "number" or "text"; a lock gives a pattern such as `^\d{4}$`. */
export function codeKind(format: unknown): CodeKind | null {
  if (!format) return null;
  const f = String(format);
  if (f === 'number') return 'digits';
  if (f === 'text') return 'text';
  return /\\d|0-9/.test(f) && !/[a-z]/i.test(f.replace(/\\d/g, '')) ? 'digits' : 'text';
}

export interface CodeBox {
  ref: RefObject<HTMLInputElement | null>;
  /** The typed code, once. The box is empty afterwards. */
  take: () => { code: string } | undefined;
}

export function useCode(): CodeBox {
  const ref = useRef<HTMLInputElement | null>(null);
  const take = () => {
    const box = ref.current;
    const code = box?.value.trim();
    if (box) box.value = '';
    return code ? { code } : undefined;
  };
  return { ref, take };
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function CodePad({ box, kind, onEnter }: { box: CodeBox; kind: CodeKind; onEnter: () => void }) {
  const timer = useRef<number>(undefined);
  useEffect(() => {
    const el = box.ref.current;
    if (!el) return;
    const forget = () => { el.value = ''; };
    const hidden = () => { if (document.hidden) forget(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', forget);
    // With a mouse there is a keyboard too: let people type straight away. Later, because the
    // sheet puts the focus on its close button first.
    const focus = window.setTimeout(() => { if (window.matchMedia?.('(pointer: fine)').matches) el.focus({ preventScroll: true }); });
    return () => {
      window.clearTimeout(focus);
      forget();
      window.clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', forget);
    };
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const touched = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { if (box.ref.current) box.ref.current.value = ''; }, FORGET);
  };
  const edit = (f: (v: string) => string) => {
    const el = box.ref.current;
    if (!el) return;
    el.value = f(el.value).slice(0, 32);
    touched();
  };

  return (
    <div className="sd-code">
      {/* Not type=password: browsers offer to save those. CSS draws the dots. */}
      <input
        ref={box.ref}
        className="sd-codebox"
        type="text"
        inputMode={kind === 'digits' ? 'none' : 'text'}
        aria-label="Code"
        placeholder="Code"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-1p-ignore
        data-lpignore="true"
        data-bwignore
        data-form-type="other"
        onInput={touched}
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat && box.ref.current?.value) { e.preventDefault(); onEnter(); } }}
      />
      {kind === 'digits' && (
        <div className="sd-keys" role="group" aria-label="Number keys">
          {KEYS.map((k) => <button key={k} type="button" onClick={() => edit((v) => v + k)}>{k}</button>)}
          <button type="button" className="is-quiet" onClick={() => edit(() => '')}>Clear</button>
          <button type="button" onClick={() => edit((v) => `${v}0`)}>0</button>
          <button type="button" className="is-quiet" aria-label="Delete the last number" onClick={() => edit((v) => v.slice(0, -1))}><Delete size={20} /></button>
        </div>
      )}
    </div>
  );
}
