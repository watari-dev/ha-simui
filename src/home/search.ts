// The find box: rooms, pages and devices by name. Rooms come first, because most searches are
// for a place.

import type { HomeModel, Line } from './model';

export type Found =
  | { kind: 'room'; key: string; name: string; note: string; id: string }
  | { kind: 'page'; key: string; name: string; note: string; id: string }
  | { kind: 'device'; key: string; name: string; note: string; line: Line };

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
const wordsIn = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const MOST = 12;

/** Every word typed has to start a word of the name or of its room, or, failing that, be somewhere in the name. */
export function find(model: HomeModel, pages: { id: string; name: string }[], typed: string): Found[] {
  const want = wordsIn(typed);
  if (!want.length) return [];
  /** 0: the name begins with it. 1: the name has it. 2: only the room does. 3: inside a word, as in "Deckenlampe". */
  const rank = (name: string, note = ''): number => {
    const own = wordsIn(name);
    const all = [...own, ...wordsIn(note)];
    if (!want.every((w) => all.some((x) => x.startsWith(w)))) return want.every((w) => own.some((x) => x.includes(w))) ? 3 : 9;
    return own[0]?.startsWith(want[0]) ? 0 : want.some((w) => own.some((x) => x.startsWith(w))) ? 1 : 2;
  };
  const out: { f: Found; at: number }[] = [];
  const put = (f: Found, group: number, note?: string) => { const r = rank(f.name, note); if (r < 9) out.push({ f, at: group + r }); };

  for (const f of model.floors) {
    for (const r of f.rooms) {
      if (!r.lines.length && !r.sensors.length) continue;
      put({ kind: 'room', key: r.id, name: r.name, note: f.name ?? 'Room', id: r.id }, 0);
      for (const l of r.lines) put({ kind: 'device', key: `${r.id} ${l.key}`, name: l.name, note: r.name, line: l }, 20, r.name);
    }
    for (const l of f.climate) put({ kind: 'device', key: l.key, name: l.name, note: f.name ?? '', line: l }, 20, f.name ?? '');
  }
  for (const p of pages) put({ kind: 'page', key: p.id, name: p.name, note: 'Page', id: p.id }, 10);
  for (const l of model.house) put({ kind: 'device', key: l.key, name: l.name, note: 'Whole home', line: l }, 20);
  // Sorting keeps the order of the home among equals.
  return out.sort((a, b) => a.at - b.at).slice(0, MOST).map((x) => x.f);
}
