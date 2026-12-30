import { useState } from 'react';

/** A name you can type over. Saved on Enter or on leaving the field; empty means the usual name. */
export function NameField({ value, label, autoFocus, onSave, onClose }: {
  value: string; label: string; autoFocus?: boolean; onSave: (name: string | undefined) => void; onClose?: () => void;
}) {
  const [text, setText] = useState(value);
  const save = () => {
    const name = text.replace(/\|/g, ' ').trim(); // a bar would split the name inside a sheet's address
    if (name !== value) onSave(name || undefined);
    setText(name || value);
    onClose?.();
  };
  return (
    <input
      className="sh-field"
      aria-label={label}
      value={text}
      autoFocus={autoFocus}
      enterKeyHint="done"
      maxLength={60}
      onFocus={(e) => { if (autoFocus) e.target.select(); }}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); if (onClose) save(); else e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setText(value); onClose?.(); }
      }}
    />
  );
}
