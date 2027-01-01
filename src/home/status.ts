// What is on, off or gone: the state a line boils down to, and which lines a room shows.

import type { HassEntities, HassEntity } from '../types';
import type { HomeModel, Line, LineKind } from './model';
import { OTHER, TABS } from './model';
import { countWord } from './names';
import { beepSay, hazardSay } from './hazard';

/** Gone. `unknown` is not gone: many remotes and shades stay unknown until first used. */
export const isDead = (e: HassEntity | undefined): boolean => !e || e.state === 'unavailable';
/** Nothing to read, for things that only report. */
export const isBlank = (e: HassEntity | undefined): boolean => isDead(e) || e!.state === 'unknown';
/** Kinds with nothing to show or press until they report. */
const REPORTS = new Set<LineKind>(['contact', 'energy', 'appliance', 'alarm']);

/** A group that says "on" while every lamp in it is out of reach. */
export const allGone = (e: HassEntity, states: HassEntities): boolean => {
  const of = e.attributes.entity_id;
  return Array.isArray(of) && of.length > 0 && of.every((id) => isDead(states[id as string]));
};

/** a: active, i: idle, o: offline. One letter, so a room can watch all its lines as one string. */
export type Mark = 'a' | 'i' | 'o';

const ACTIVE: Partial<Record<LineKind, (e: HassEntity) => boolean>> = {
  climate: (e) => e.state !== 'off',
  lock: (e) => e.state !== 'locked',
  contact: (e) => e.state === 'on',
  cover: (e) => e.state !== 'closed',
  garage: (e) => e.state !== 'closed',
  valve: (e) => e.state !== 'closed',
  robot: (e) => ['cleaning', 'returning', 'mowing', 'error'].includes(e.state),
  air: (e) => e.state !== 'off',
  media: (e) => e.state === 'playing' || (e.state === 'paused' && !!e.attributes.media_title),
  camera: () => false,
  alarm: (e) => e.state !== 'disarmed',
  energy: () => true,
  appliance: (e) => !/^(off|idle|0|none|standby|finished|complete[d]?)$/i.test(e.state),
};

/** A lock whose door stands open, whatever the bolt says. */
export const ajar = (l: Line, states: HassEntities): boolean => !!l.door?.some((id) => states[id]?.state === 'on');

export function markOf(line: Line, states: HassEntities): Mark {
  if (ajar(line, states)) return 'a';
  const live = line.ids.map((id) => states[id]).filter((e) => !isDead(e) && !allGone(e!, states) && !(REPORTS.has(line.kind) && isBlank(e)));
  if (!live.length || (line.kind === 'energy' && isBlank(states[line.ids[0]]))) return 'o';
  const on = ACTIVE[line.kind] ?? ((e: HassEntity) => e.state === 'on');
  return live.some((e) => e.state !== 'unknown' && on(e)) ? 'a' : 'i';
}

/** Lines a room shows on Home before "3 more". */
const CAP = 6;
/** The first to go when a room is full. */
const LEAVE_FIRST: LineKind[] = ['valve', 'switch', 'air', 'robot', 'media', 'fan', 'cover', 'climate', 'garage', 'light'];

export interface Shown {
  lines: Line[];
  offline: Line[];
  more: number;
}

export function pickLines(lines: Line[], marks: string, tab: string | null): Shown {
  const mark = new Map(lines.map((l, i) => [l.key, marks[i] as Mark]));
  const at = (l: Line) => mark.get(l.key) ?? 'o';

  if (tab) {
    const kinds = TABS[tab] ?? [];
    const of = lines.filter((l) => kinds.includes(l.kind));
    return { lines: of.filter((l) => at(l) !== 'o'), offline: of.filter((l) => at(l) === 'o' && l.kind !== 'media'), more: 0 };
  }

  const wanted = lines.filter((l) => !l.quiet && l.kind !== 'camera' && (l.kind !== 'contact' || at(l) === 'a') && (l.kind !== 'appliance' || at(l) === 'a'));
  const offline = wanted.filter((l) => at(l) === 'o' && l.kind !== 'media');
  let live = wanted.filter((l) => at(l) !== 'o');
  // One quiet speaker is enough. Everything that plays stays.
  const idle = live.filter((l) => l.kind === 'media' && at(l) === 'i');
  if (idle.length) {
    const keep = live.some((l) => l.kind === 'media' && at(l) === 'a') ? null : idle.find((l) => /speaker|sonos|homepod/i.test(l.name)) ?? idle[0];
    live = live.filter((l) => !idle.includes(l) || l === keep);
  }
  const all = live.length;
  if (all > CAP + 1) {
    for (const kind of LEAVE_FIRST) {
      for (let i = live.length - 1; i >= 0 && live.length > CAP; i--) {
        if (live[i].kind === kind && at(live[i]) === 'i') live.splice(i, 1);
      }
    }
    live.splice(CAP + 2); // a room where nearly everything is on
  }
  return { lines: live, offline, more: all - live.length };
}

export const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "Door", "Sliding Door": plain words, small inside a sentence. A name of its own keeps its capitals. */
const PLAIN = /^((front|back|side|sliding|main|patio|garage|cat|roof|left|right|big|small|middle) )*(door|window|gate|lock|garage|skylight|blinds?|curtains?|contact)s?$/i;
export const plainLower = (s: string) => (PLAIN.test(s) ? s.toLowerCase() : s);
export const list = (n: string[]) => (n.length < 2 ? n[0] ?? '' : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);

/** Whether a name needs its room beside it, away from that room: "Front Door" does not. */
export const saysWhere = (name: string, room: string): boolean =>
  !room || name.toLowerCase().includes(room.toLowerCase()) || /\b(front|back|side)\b/i.test(name);

/** "Strip and fan offline" */
export const offlineText = (lines: Line[]): string => {
  const names = lines.map((l) => l.name);
  return names.length > 3 ? `${countWord(names.length)} devices offline` : `${list(names)} offline`;
};

/** Smoke, a ringing alarm or water, worst first, as a sentence. Empty when all is well. */
export function dangerSay(m: HomeModel, states: HassEntities): string {
  const on = (ids: string[]) => ids.filter((id) => states[id]?.state === 'on');
  const danger = (id: string) => (m.watch.heard.includes(id) ? beepSay : hazardSay)(states[id]);
  const smoke = [...on(m.watch.smoke), ...on(m.watch.heard)];
  if (smoke.length) return `${danger(smoke[0])}.`;
  const rung = ['triggered', 'pending'].find((x) => m.watch.alarms.some((id) => states[id]?.state === x));
  if (rung) return rung === 'pending' ? 'The alarm is about to go off.' : 'The alarm has gone off.';
  const water = on(m.watch.water);
  return water.length ? `${danger(water[0])}${water.length > 1 ? `, and ${lower(countWord(water.length - 1))} more` : ''}.` : '';
}

/** The two sentences at the top, a line each: the thing to know, then the rest. A third line, "hot", means act now. */
export function headline(m: HomeModel, states: HassEntities, hello: string): string {
  const rooms = m.floors.flatMap((f) => f.rooms).filter((r) => !r.hidden && !r.aside);
  const lines = [
    ...m.house.map((l) => ({ l, room: '' })),
    ...rooms.flatMap((r) => r.lines.filter((l) => !r.hiddenLines.includes(l.key)).map((l) => ({ l, room: r.id === OTHER ? '' : r.name }))),
  ];
  // Hiding a room does not hide its open door.
  const behind = m.floors.flatMap((f) => f.rooms).filter((r) => r.hidden && !r.aside)
    .flatMap((r) => r.lines.filter((l) => (l.kind === 'lock' || l.kind === 'garage') && !r.hiddenLines.includes(l.key)).map((l) => ({ l, room: r.name })));
  const active = (kind: LineKind) => [...lines, ...behind].filter((x) => x.l.kind === kind && markOf(x.l, states) === 'a');
  const where = (x: { l: Line; room: string }) => (saysWhere(x.l.name, x.room) ? x.l.name : `${x.room} ${plainLower(x.l.name)}`);

  const danger = dangerSay(m, states);
  // Every lock counts here, hidden from Home or not: this line is trusted on the way to bed.
  const everyLock = [...m.house.map((l) => ({ l, room: '' })), ...m.floors.flatMap((f) => f.rooms.flatMap((r) => r.lines.map((l) => ({ l, room: r.name }))))]
    .filter((x) => x.l.kind === 'lock' && !x.l.quiet);
  const everyDoor = m.floors.flatMap((f) => f.rooms.flatMap((r) => r.lines)).filter((l) => (l.kind === 'garage' && !l.quiet) || l.kind === 'contact');
  const shut = everyDoor.every((l) => l.ids.every((id) => (l.kind === 'garage' ? states[id]?.state === 'closed' : states[id]?.state === 'off')));
  const silent = everyLock.filter((x) => x.l.ids.some((id) => isBlank(states[id])));
  const locks = active('lock').filter((x) => !x.l.quiet && (ajar(x.l, states) || x.l.ids.some((id) => !['locked', 'locking', 'unknown', 'unavailable'].includes(states[id]?.state ?? 'unknown'))));
  const jammed = locks.find((x) => x.l.ids.some((id) => states[id]?.state === 'jammed'));
  const garages = active('garage').filter((x) => !x.l.quiet);
  const open = active('contact');

  /** Two that are open are named, if that fits on one line. */
  const both = (xs: { l: Line; room: string }[], word: string) => {
    const s = xs.length === 2 ? `${where(xs[0])} and ${where(xs[1])} are ${word}.` : '';
    return s.length > 0 && s.length <= 46 ? s : '';
  };
  // In a home with locks an open patio door is an ordinary day. It is news with the alarm on, or with nobody in.
  const armed = m.watch.alarms.some((id) => states[id]?.state.startsWith('armed'));
  const people = m.watch.people.filter((id) => !isBlank(states[id]));
  const empty = people.length > 0 && people.every((id) => states[id].state !== 'home');
  const loud = open.length > 0 && (!everyLock.length || armed || empty);
  let first: string;
  if (danger) first = danger;
  else if (jammed) first = `${where(jammed).replace(/\s*lock$/i, '') || 'A door'} lock is jammed.`;
  else if (locks.length) {
    first = locks.length === 1
      ? `${where(locks[0]).replace(/\s*lock$/i, '') || 'A door'} is ${ajar(locks[0].l, states) ? 'open' : 'unlocked'}.`
      : both(locks, 'unlocked') || `${countWord(locks.length)} doors are unlocked.`;
  } else if (garages.length) first = garages.length === 1 ? `${where(garages[0])} is open.` : `${countWord(garages.length)} garage doors are open.`;
  else if (loud) {
    const word = open.every((x) => /window|skylight/i.test(x.l.name) || x.l.ids.some((id) => states[id]?.attributes.device_class === 'window')) ? 'windows' : 'doors';
    first = open.length === 1 ? `${where(open[0])} is open.` : both(open, 'open') || `${countWord(open.length)} ${word} are open.`;
  } else if (silent.length) first = silent.length === 1 ? `${where(silent[0])} lock is offline.` : `${countWord(silent.length)} locks are offline.`;
  else if (everyLock.length) {
    // Only what has a lock is locked. The rest is shut, or it is not.
    const who = everyLock.length === 1 ? `${where(everyLock[0]).replace(/\s*lock$/i, '') || 'The door'} is` : `${countWord(everyLock.length)} doors are`;
    first = `${who} locked${shut && everyDoor.length ? ', the rest is shut' : ''}.`;
  }
  else first = `${hello}.`;

  const roomsWith = (kind: LineKind, test: (e: HassEntity) => boolean) =>
    new Set(lines.filter((x) => x.l.kind === kind && x.l.ids.some((id) => states[id] && test(states[id]))).map((x) => x.room)).size;
  const lit = new Set(active('light').filter((x) => lines.includes(x)).map((x) => x.room)).size;
  const playing = roomsWith('media', (e) => e.state === 'playing');
  const inRooms = (n: number) => `${lower(countWord(n))} room${n === 1 ? '' : 's'}`;
  const parts: string[] = open.length && !loud && !danger ? [open.length === 1 ? `${where(open[0])} is open` : `${countWord(open.length)} others are open`] : [];
  const lamps = [...new Set(lines.filter((x) => x.l.kind === 'light').flatMap((x) => x.l.ids))];
  const quietLamps = lamps.filter((id) => isBlank(states[id])).length;
  // A light in a hidden room is none of Home's business, but "all" would be untrue.
  const hiddenLit = !lit && m.floors.some((f) => f.rooms.some((r) => r.lines.some((l) => l.kind === 'light' && l.ids.some((id) => states[id]?.state === 'on'))));
  const add = (s: string) => parts.push(parts.length ? lower(s) : s);
  // "In one room" says nothing where there is only one, or none.
  const few = m.floors.reduce((n, f) => n + f.rooms.filter((r) => r.lines.length).length, 0) < 2;
  const on = few ? lamps.filter((id) => states[id]?.state === 'on').length : 0;
  if (lit) add(few ? `${countWord(on)} light${on === 1 ? '' : 's'} on` : `Lights on in ${inRooms(lit)}`);
  else if (lamps.length && !hiddenLit && quietLamps < lamps.length) add(quietLamps ? `Lights off, ${lower(countWord(quietLamps))} offline` : 'All lights off');
  if (playing) parts.push(few ? (parts.length ? 'something is playing' : 'Something is playing') : `${parts.length ? 'sound' : 'Sound'} in ${inRooms(playing)}`);
  const second = parts.join(', ');
  return `${first}\n${second ? `${second.charAt(0).toUpperCase()}${second.slice(1)}.` : ''}${danger ? '\nhot' : ''}`;
}
