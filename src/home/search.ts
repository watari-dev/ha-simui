// The find box: rooms, pages and devices by name. Rooms come first, because most searches are
// for a place.

import type { HomeModel, Line } from './model';

export type Found =
  | { kind: 'room'; key: string; name: string; note: string; id: string }
  | { kind: 'page'; key: string; name: string; note: string; id: string }
  | { kind: 'reading'; key: string; name: string; note: string; id: string }
  | { kind: 'device'; key: string; name: string; note: string; line: Line };

const plain = (s: string) => s.toLowerCase().replace(/\ba\/c\b/g, 'ac').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
export const wordsIn = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const MOST = 12;

/** What people call a thing when they look for it. */
export const SAID: Partial<Record<Line['kind'], string>> = { light: 'light', fan: 'fan', lock: 'door lock', camera: 'camera', cover: 'blind curtain shade', climate: 'heating thermostat', media: 'music speaker', garage: 'garage gate', contact: 'sensor' };
/** What people type when they mean a page. Its own name comes first; these are for when nothing else is called that. */
const ABOUT: Record<string, string> = {
  sensors: 'battery batteries motion temperature humidity readings', server: 'server nas computer network wifi updates backups containers', climate: 'heating cooling thermostat',
  security: 'alarm cameras windows', power: 'electricity solar battery usage', media: 'music speakers tv', scenes: 'scripts routines',
};
const MEASURES: Record<string, string> = {
  temperature: 'Temperature', humidity: 'Humidity', carbon_dioxide: 'CO₂', pm25: 'Dust', aqi: 'Air quality', volatile_organic_compounds: 'Air quality',
  illuminance: 'Brightness', moisture: 'Moisture', pressure: 'Pressure',
};
const alsoCalled = (l: Line) => [l.maker, SAID[l.kind], l.heater && 'heater heating', l.zones && 'ac aircon air conditioner conditioning cooling'].filter(Boolean).join(' ');

interface Entry { f: Found; own: string[]; all: string[]; group: number }
/** The words of every name, looked up once for a home: a letter typed must not do it again. */
const kept = new WeakMap<HomeModel, { pages: unknown; entries: Entry[] }>();

export function entriesOf(model: HomeModel, pages: { id: string; name: string }[]): Entry[] {
  const had = kept.get(model);
  if (had?.pages === pages) return had.entries;
  const entries: Entry[] = [];
  const put = (f: Found, group: number, note = '') => { const own = wordsIn(f.name); entries.push({ f, own, all: [...own, ...wordsIn(note)], group }); };
  for (const f of model.floors) {
    for (const r of f.rooms) {
      if (!r.lines.length && !r.sensors.length) continue;
      put({ kind: 'room', key: r.id, name: r.name, note: f.name ?? 'Room', id: r.id }, 0);
      r.measures?.forEach((m, i) => put({ kind: 'reading', key: r.sensors[i], name: MEASURES[m] ?? 'Reading', note: r.name, id: r.sensors[i] }, 25, `${r.name} ${m === 'carbon_dioxide' ? 'co2' : ''} sensor`));
      for (const l of r.lines) put({ kind: 'device', key: `${r.id} ${l.key}`, name: l.name, note: r.name, line: l }, 20, `${r.name} ${alsoCalled(l)}`);
    }
    for (const l of f.climate) put({ kind: 'device', key: l.key, name: l.name, note: f.name ?? '', line: l }, 20, `${f.name ?? ''} ${alsoCalled(l)}`);
  }
  for (const p of pages) put({ kind: 'page', key: p.id, name: p.name, note: 'Page', id: p.id }, 10, ABOUT[p.id]);
  for (const l of model.house) put({ kind: 'device', key: l.key, name: l.name, note: 'Whole home', line: l }, 20, alsoCalled(l));
  for (const t of model.tools) put({ kind: 'device', key: t.line.key, name: t.line.name, note: t.note, line: t.line }, 30);
  kept.set(model, { pages, entries });
  return entries;
}

/** Every word typed has to start a word of the name or of its room, or, failing that, be somewhere in the name. */
export function find(model: HomeModel, pages: { id: string; name: string }[], typed: string): Found[] {
  const want = wordsIn(typed);
  if (!want.length) return [];
  /** 0: the name begins with it. 1: the name has it. 2: only the room does. 3: inside a word, as in "Deckenlampe". */
  const rank = ({ own, all }: Entry): number => {
    if (!want.every((w) => all.some((x) => x.startsWith(w)))) return want.every((w) => own.some((x) => x.includes(w))) ? 3 : 9;
    return own[0]?.startsWith(want[0]) ? 0 : want.some((w) => own.some((x) => x.startsWith(w))) ? 1 : 2;
  };
  const out: { f: Found; at: number }[] = [];
  for (const e of entriesOf(model, pages)) { const r = rank(e); if (r < 9) out.push({ f: e.f, at: (r === 3 ? 100 : r === 2 && e.f.kind === 'page' ? 15 : e.group) + r }); }
  // Sorting keeps the order of the home among equals.
  return out.sort((a, b) => a.at - b.at).slice(0, MOST).map((x) => x.f);
}
