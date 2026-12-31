/** Something that changes and is listened to, and that a part of the app can stop hearing about for a while. */
export interface Holdable<T> {
  get: () => T;
  subscribe: (l: () => void) => () => void;
  set: (v: T) => void;
}

export function holdable<T>(first: T): Holdable<T> {
  let value = first;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    set: (v) => { if (v !== value) { value = v; listeners.forEach((l) => l()); } },
  };
}

/** The same thing with a door in it: while it is shut, everybody behind it sees what there was. */
export interface Gate<T> {
  get: () => T;
  subscribe: (l: () => void) => () => void;
  shut: () => void;
  /** Listen again, and hear at once if something changed. */
  open: () => void;
  /** Stay shut, but catch up. */
  sync: () => void;
}

export function gateTo<T>(from: { get: () => T; subscribe: (l: () => void) => () => void }): Gate<T> {
  const listeners = new Set<() => void>();
  let held: { v: T } | null = null;
  let off: (() => void) | undefined;
  const tell = () => listeners.forEach((l) => l());
  const follow = () => { if (!held && listeners.size) off ??= from.subscribe(tell); };
  const stop = () => { off?.(); off = undefined; };
  return {
    get: () => (held ? held.v : from.get()),
    subscribe(l) {
      listeners.add(l);
      follow();
      return () => { listeners.delete(l); if (!listeners.size) stop(); };
    },
    shut() { if (!held) { held = { v: from.get() }; stop(); } },
    open() {
      if (!held) return;
      const { v } = held;
      held = null;
      follow();
      if (v !== from.get()) tell();
    },
    sync() { if (held && held.v !== from.get()) { held = { v: from.get() }; tell(); } },
  };
}
