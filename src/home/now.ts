// What the short views say: the Home page, the room list, the room tiles and the sentence on
// top of a page. No React here, so the rules can be tested as plain functions.
//
// Order never follows what is on. A room keeps its place, so people find it without reading.

import type { HassEntities, HassEntity } from '../types';
import type { CameraInfo } from '../camera/list';
import { isGuarded } from '../dashboard/rows/guard';
import { byText, domainOf, friendly } from '../util';
import { leavesOf } from './curate';
import { acSay } from './ac';
import { OTHER, watched, type HomeModel, type HomeRoom, type Line, type LineKind } from './model';
import { countWord } from './names';
import { ajar, dangerSay, isBlank, isDead, list, lower, markOf, plainLower, saysWhere } from './status';
import { warmthOf } from './warmth';

export interface Placed { line: Line; room: HomeRoom | null }
/** The room a device away from its room has to name. Empty when its own name says it. */
export const placeOf = (p: Placed): string => (p.room && !saysWhere(p.line.name, p.room.name) ? p.room.name : '');
/** The same in one piece: "Bedroom Window". */
export const placedName = (p: Placed): string => { const place = placeOf(p); return place && p.line.kind !== 'media' && !p.line.name.includes(' ') ? `${place} ${p.line.name}` : p.line.name; };

const everyRoom = (m: HomeModel): HomeRoom[] => m.floors.flatMap((f) => f.rooms).filter((r) => !r.aside && (r.lines.length > 0 || r.sensors.length > 0));

/** Rooms people see: not hidden, and not the bucket for devices without a room. */
export const roomsOf = (m: HomeModel): HomeRoom[] => everyRoom(m).filter((r) => !r.hidden);

/** A room's name in a sentence. The bucket for devices without a room has none. */
const called = (r: HomeRoom | null): string => (!r || r.id === OTHER ? '' : r.name);

/** A place with nothing to press: a cupboard with a thermometer, a lane with a camera. */
export const isBare = (r: HomeRoom): boolean => r.lines.every((l) => l.kind === 'camera' || l.quiet);

/** What a page keeps folded until somebody asks: the sockets of routers and bridges, the fan over a shower. */
const VENTS = /\b(exhaust|extractor|ventilation|range ?hood|bathroom fan)\b/i;
export const folded = (tab: string | null, l: Line): boolean => (tab === 'switches' ? !!l.quiet : tab === 'climate' && l.kind === 'fan' && VENTS.test(l.name));

/** A home so small that every device fits on Home. It needs no list of rooms. Hiding rooms does not make it small. */
export function isSmall(m: HomeModel): boolean {
  const rooms = everyRoom(m);
  return rooms.length <= 6 && rooms.reduce((n, r) => n + r.lines.filter((l) => !l.quiet && l.kind !== 'contact').length, 0) <= 24;
}

export const visible = (r: HomeRoom): Line[] => r.lines.filter((l) => !r.hiddenLines.includes(l.key));

/** Every line of some kinds, the whole-home ones first. Hiding a room does not hide its open door: `all`. */
export function placed(m: HomeModel, kinds: LineKind[], all?: 'all'): Placed[] {
  const ok = (l: Line) => kinds.includes(l.kind) && !l.quiet;
  return [
    ...[...m.house, ...m.floors.flatMap((f) => f.climate)].filter(ok).map((line) => ({ line, room: null })),
    ...(all ? everyRoom(m) : roomsOf(m)).flatMap((room) => visible(room).filter(ok).map((line) => ({ line, room }))),
  ];
}

export const idsOf = (list: Placed[]): string[] => list.flatMap((p) => watched(p.line));

export const lightsOf = (r: HomeRoom): Line[] => visible(r).filter((l) => l.kind === 'light');
const isOn = (id: string, s: HassEntities) => s[id]?.state === 'on';
/** The lamps behind some lines that are on: what "All off" turns off and Undo brings back. */
export function litLamps(lines: Line[], states: HassEntities): string[] {
  const ids = lines.flatMap((l) => l.ids).filter((id) => isOn(id, states));
  return [...new Set(ids.flatMap((id) => {
    const lamps = leavesOf(id, states).filter((x) => isOn(x, states) && domainOf(x) === 'light');
    return lamps.length ? lamps : [id]; // a group that is on, of lamps that do not say so
  }))];
}

// ── doors ───────────────────────────────────────────────────────────────────

/** Worst first: 0 unlocked, 1 a garage door or a locked door standing open, 2 any other door or window. 8: nobody knows. 9: shut. */
export function openness(p: Placed, states: HassEntities): number {
  if (ajar(p.line, states)) return p.line.ids.every((id) => states[id]?.state === 'locked') ? 1 : 0;
  if (p.line.ids.some((id) => isBlank(states[id]))) return 8;
  const m = markOf(p.line, states);
  if (m === 'o') return 8;
  if (m !== 'a') return 9;
  if (p.line.kind === 'lock') return p.line.ids.some((id) => !['locked', 'locking'].includes(states[id].state)) ? 0 : 9;
  return p.line.kind === 'garage' ? 1 : 2;
}

export const FRONT = /front|main|entry|entrance|haupt|entrée|voor/i;

/** At rest: the front door and the garage, the two people reach for. */
export function mainDoors(all: Placed[]): Placed[] {
  const locks = all.filter((p) => p.line.kind === 'lock').sort((a, b) => Number(FRONT.test(b.line.name)) - Number(FRONT.test(a.line.name)));
  const garages = all.filter((p) => p.line.kind === 'garage');
  return [...locks.slice(0, garages.length ? 1 : 2), ...garages.slice(0, 1)];
}

// ── one room, in a few words ────────────────────────────────────────────────

export interface RoomNow {
  lit: number;
  music: boolean;
  /** `hot`: somebody could walk in. */
  open: '' | 'Open' | 'Unlocked' | 'Door open' | 'Window open';
  hot: boolean;
  /** "Heating", "Cooling" or nothing. */
  air: '' | 'Heating' | 'Cooling';
  temp: number | null;
  offline: boolean;
}

export function roomNow(r: HomeRoom, s: HassEntities): RoomNow {
  const lines = visible(r).filter((l) => !l.quiet);
  const active = (k: LineKind) => lines.filter((l) => l.kind === k && markOf(l, s) === 'a');
  const at = (k: LineKind) => active(k).map((line) => ({ line, room: r }));
  const standing = active('lock').some((l) => ajar(l, s));
  const unlocked = !standing && at('lock').some((p) => openness(p, s) === 0);
  const garage = active('garage').length > 0 || standing;
  const contacts = active('contact');
  const pane = contacts.length > 0 && contacts.every((l) => /window|skylight/i.test(l.name) || l.ids.some((id) => s[id]?.attributes.device_class === 'window'));
  const doing = [...active('climate').flatMap((l) => l.ids), ...active('fan').flatMap((l) => l.heater ?? [])].map((id) => String(s[id]?.attributes.hvac_action ?? ''));
  const w = warmthOf(r.temperatures, s);
  return {
    lit: active('light').length,
    music: active('media').some((l) => l.ids.some((id) => s[id]?.state === 'playing')),
    open: unlocked ? 'Unlocked' : garage ? 'Door open' : contacts.length ? (pane ? 'Window open' : 'Door open') : '',
    hot: unlocked || garage,
    // A fan heater says "cooling" when it only blows.
    air: doing.some((d) => /heating/.test(d)) ? 'Heating' : active('climate').some((l) => l.ids.some((id) => s[id]?.attributes.hvac_action === 'cooling')) ? 'Cooling' : '',
    temp: w ? Math.round(w.v) : null,
    offline: lines.length > 0 && lines.every((l) => markOf(l, s) === 'o'),
  };
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The line under a room's name on its tile: an open door by itself, else two facts at most. */
export function tileWords(n: RoomNow): string {
  if (n.open) return n.open;
  const facts = [
    n.lit ? `${count(n.lit, 'light')}${n.music ? '' : ' on'}` : '',
    n.music ? 'music' : '',
    n.air,
  ].filter(Boolean).slice(0, 2);
  if (facts.length) return facts.map((f, i) => (i ? lower(f) : f.charAt(0).toUpperCase() + f.slice(1))).join(', ');
  return n.offline ? 'Offline' : '';
}

/** Whether every one of these lights is known to be off, the hidden ones too. Nobody should trust a "dark" that is not. */
export function allDark(lines: Line[], s: HassEntities): boolean {
  const ids = lines.flatMap((l) => l.ids).filter((id) => !isBlank(s[id]));
  return ids.length > 0 && !ids.some((id) => s[id].state === 'on') && ids.length === lines.flatMap((l) => l.ids).length;
}

/** "two more unlocked, one more open": an unlocked door is not an open one. */
function andMore(lines: Line[], s: HassEntities): string {
  const bolts = lines.filter((l) => l.kind === 'lock' && !ajar(l, s)).length;
  return [[bolts, 'unlocked'], [lines.length - bolts, 'open']].filter(([n]) => n).map(([n, w]) => `${lower(countWord(Number(n)))} more ${w}`).join(', ');
}

/** The sentence under a room's name on its own page. */
export function roomSay(r: HomeRoom, s: HassEntities): string {
  const n = roomNow(r, s);
  const lines = visible(r).filter((l) => !l.quiet);
  const doors = ['lock', 'garage', 'contact'].flatMap((k) => lines.filter((l) => l.kind === k && openness({ line: l, room: r }, s) < 3));
  const facts = [
    n.lit ? `${countWord(n.lit)} light${n.lit === 1 ? '' : 's'} on` : '',
    ...doors.slice(0, 2).map((l) => `${plainLower(l.name)} is ${l.kind === 'lock' && !ajar(l, s) ? 'unlocked' : 'open'}`),
    andMore(doors.slice(2), s),
    n.air ? lower(n.air) : '',
    n.music ? 'music playing' : '',
  ].filter(Boolean);
  const temp = n.temp === null ? '' : `${n.temp}°.`;
  const rest = facts.length ? `${facts.join(', ')}.` : n.offline ? 'Everything is offline.' : allDark(r.lines.filter((l) => l.kind === 'light'), s) ? 'All lights off.' : '';
  return [temp, rest && rest.charAt(0).toUpperCase() + rest.slice(1)].filter(Boolean).join(' ');
}

// ── a device page, in a sentence ────────────────────────────────────────────

const inRooms = (names: string[]) => (!names.length ? '' : names.length <= 2 ? `in ${list(names)}` : `in ${lower(countWord(names.length))} rooms`);
const offline = (n: number) => (n ? `${lower(countWord(n))} offline` : '');

/** The state of one kind of device in a sentence. It says "off" only of what has said so itself. */
export function tabSay(tab: string, m: HomeModel, s: HassEntities): string {
  // A device page shows hidden rooms as well, and the plugs that never show on Home.
  const rooms = everyRoom(m);
  const inEvery = (...kinds: LineKind[]) => [
    ...[...m.house, ...m.floors.flatMap((f) => f.climate)].filter((l) => kinds.includes(l.kind)).map((line) => ({ line, room: null as HomeRoom | null })),
    ...rooms.flatMap((room) => visible(room).filter((l) => kinds.includes(l.kind)).map((line) => ({ line, room: room as HomeRoom | null }))),
  ];
  const namesOf = (ps: Placed[]) => [...new Set(ps.map((p) => called(p.room)).filter(Boolean))];
  const split = (all: Placed[]) => {
    const at = all.map((p) => (p.line.ids.every((id) => isBlank(s[id])) ? 'o' : markOf(p.line, s)));
    return { on: all.filter((_, i) => at[i] === 'a'), gone: at.filter((x) => x === 'o').length, all: all.length };
  };
  const rest = (off: string, x: { gone: number; all: number }) => (!x.all ? '' : x.gone === x.all ? 'Everything is offline.' : x.gone ? `${off}, ${offline(x.gone)}.` : `${off}.`);

  if (tab === 'lights') {
    const x = split(inEvery('light'));
    if (x.on.length) return `${[`${countWord(x.on.length)} on`, inRooms(namesOf(x.on))].filter(Boolean).join(', ')}.`;
    const hidden = rooms.some((r) => r.lines.some((l) => l.kind === 'light' && l.ids.some((id) => isOn(id, s))));
    if (hidden) return '';
    return x.gone ? rest('Lights off', x) : allDark(rooms.flatMap((r) => r.lines.filter((l) => l.kind === 'light')), s) ? rest('Every light is off', x) : 'Lights off.';
  }
  if (tab === 'climate') {
    const units = m.house.filter((l) => l.zones);
    const big = units.map((l) => acSay(l.ids[0], l.zones!, s)).filter(Boolean).join('. ');
    const x = split(inEvery('climate').filter((p) => !p.line.zones));
    const warm = inEvery('fan').filter((p) => p.line.heater && /heating/.test(String(s[p.line.heater]?.attributes.hvac_action ?? '')));
    const doing = (what: RegExp) => x.on.filter((p) => p.line.ids.some((id) => what.test(String(s[id]?.attributes.hvac_action ?? ''))));
    const part = (word: string, ps: Placed[]) => {
      if (!ps.length) return '';
      const names = namesOf(ps);
      return !names.length ? word : names.length <= 2 ? `${word} ${list(names)}` : `${word} ${inRooms(names)}`;
    };
    const said = [part('heating', [...doing(/heating/), ...warm]), part('cooling', doing(/^cooling/))].filter(Boolean).join(', ');
    if (said || big) return `${[big, said && `${said.charAt(0).toUpperCase()}${said.slice(1)}`].filter(Boolean).join('. ')}.`;
    if (!x.all && units.length) return 'The A/C is off.';
    if (!x.on.length) return rest('Nothing is heating or cooling', x);
    return `${countWord(x.on.length)} on${doing(/idle/).length === x.on.length ? ', and waiting' : ''}.`;
  }
  if (tab === 'blinds') {
    const all = inEvery('cover');
    // Nobody knows about some blinds, so nothing is said about "all" of them.
    if (all.some((p) => p.line.blindly)) {
      const y = split(all.filter((p) => !p.line.blindly));
      return y.on.length ? `${countWord(y.on.length)} open.` : '';
    }
    const x = split(all);
    const known = x.all - x.gone;
    if (!known) return rest('', x);
    const tail = x.gone ? `, ${offline(x.gone)}.` : '.';
    return !x.on.length ? `All closed${tail}` : x.on.length === known ? `All open${tail}` : `${countWord(x.on.length)} open, ${lower(countWord(known - x.on.length))} closed${tail}`;
  }
  if (tab === 'media') {
    const x = split(inEvery('media'));
    const on = x.on.filter((p) => p.line.ids.some((id) => s[id]?.state === 'playing'));
    // A speaker that is off is often out of reach as well: no word about those.
    return on.length ? `${['Playing', inRooms(namesOf(on))].filter(Boolean).join(' ')}.` : rest('Nothing is playing', { ...x, gone: x.gone === x.all ? x.gone : 0 });
  }
  if (tab === 'security') {
    // First what cannot wait. An open door is small news when there is water on the floor.
    const danger = dangerSay(m, s);
    if (danger) return danger;
    const all = inEvery('lock', 'garage', 'contact').filter((p) => !p.line.quiet);
    const at = all.map((p) => openness(p, s));
    const open = all.filter((_, i) => at[i] < 8).sort((a, b) => openness(a, s) - openness(b, s));
    const words = (p: Placed) => {
      const room = called(p.room);
      return `${saysWhere(p.line.name, room) ? p.line.name : `${room} ${plainLower(p.line.name)}`} is ${openness(p, s) === 0 && !ajar(p.line, s) ? 'unlocked' : 'open'}`;
    };
    if (open.length) return open.length <= 2 ? `${open.map(words).join(', ')}.` : `${words(open[0])}, ${andMore(open.slice(1).map((p) => p.line), s)}.`;
    return all.length && at.every((n) => n === 9) ? 'Everything is shut.' : '';
  }
  if (tab === 'switches') {
    const x = split(inEvery('switch').filter((p) => !folded(tab, p.line)));
    return x.on.length ? `${countWord(x.on.length)} on.` : rest('All off', x);
  }
  return '';
}

const OUTSIDE = /\b(outdoors?|outside|garden|yard|backyard|balcony|patio|terrace|deck|porch|driveway|pool|garage|shed|attic|loft|cellar|basement|server|cupboard|closet|storage|sauna)\b/i;

/** The temperature inside: the middle one of the rooms people live in, and the lower of two middle ones. */
export function indoors(m: HomeModel, s: HassEntities): number | null {
  const t = roomsOf(m).filter((r) => !OUTSIDE.test(r.name)).flatMap((r) => warmthOf(r.temperatures, s)?.v ?? []).sort((a, b) => a - b);
  return t.length ? Math.round(t[Math.floor((t.length - 1) / 2)]) : null;
}

const ALARM: Record<string, string> = { disarmed: 'Alarm is off', arming: 'Alarm is turning on', pending: 'Alarm is about to go off', triggered: 'Alarm has gone off' };
export const alarmWords = (e: HassEntity | undefined): string =>
  !e || isBlank(e) ? 'Alarm is offline' : ALARM[e.state] ?? (e.state.startsWith('armed') ? 'Alarm is on' : '');

const URGENT = ['triggered', 'pending', 'arming'];
/** With more than one alarm: the one that needs you, else one that is on, else the first. */
export const worstAlarm = (ids: string[], s: HassEntities): string | undefined =>
  URGENT.map((state) => ids.find((id) => s[id]?.state === state)).find(Boolean) ?? ids.find((id) => s[id]?.state.startsWith('armed')) ?? ids[0];

// ── sound ───────────────────────────────────────────────────────────────────

const TV = /\btv\b|television|monitor|projector|receiver/i;

/** What plays, once for each group of speakers. When nothing does, one speaker to start with. */
export function soundNow(all: Placed[], s: HassEntities): { playing: Placed[]; idle: Placed | null } {
  const active = all.filter((p) => markOf(p.line, s) === 'a');
  const on = new Set(active.flatMap((p) => p.line.ids));
  const follows = (p: Placed) => p.line.ids.some((id) => {
    const g = s[id]?.attributes.group_members as string[] | undefined;
    return Array.isArray(g) && g.length > 1 && g[0] !== id && on.has(g[0]);
  });
  // A soundbar that plays what the TV shows is the TV once more.
  const ofTv = (p: Placed) => !!p.room && p.line.ids.some((id) => /^tv$/i.test(String(s[id]?.attributes.media_title ?? '')))
    && active.some((x) => x !== p && x.room === p.room && (TV.test(x.line.name) || x.line.ids.some((id) => s[id]?.attributes.device_class === 'tv')));
  const playing = active.filter((p) => !follows(p) && !ofTv(p));
  const quiet = all.filter((p) => markOf(p.line, s) === 'i' && !TV.test(p.line.name) && s[p.line.ids[0]]?.attributes.device_class !== 'tv');
  return { playing, idle: playing.length ? null : quiet[0] ?? null };
}

// ── cameras and scenes ──────────────────────────────────────────────────────

/** The one camera on Home: the chosen one, else the doorbell, else whatever looks at the front. */
export function mainCamera(cams: CameraInfo[], chosen: string | undefined, s: HassEntities): CameraInfo | null {
  const here = cams.filter((c) => !c.hidden);
  const up = here.filter((c) => !isDead(s[c.id]));
  return here.find((c) => c.id === chosen) ?? up.find((c) => c.doorbell) ?? up.find((c) => FRONT.test(c.name)) ?? up[0] ?? here[0] ?? null;
}

export type SceneKind = 'night' | 'leave' | 'home' | 'movie' | 'dinner' | 'morning' | 'relax' | 'other';
/** The scenes nearly every home makes for the whole house, in the order they are offered. */
const SCENES: [SceneKind, RegExp][] = [
  ['night', /\b(good ?night|night ?time|bed ?time|sleep|gute nacht|bonne nuit|buenas noches)\b/i],
  ['movie', /\b(movie|movies|film|cinema|theat(er|re))\b/i],
  ['dinner', /\b(dinner|supper|dining|cooking)\b/i],
  ['leave', /\b(leav(e|ing)|away|goodbye|bye|going out)\b/i],
  ['home', /\b(welcome|arriv(e|ing|ed)|i.?m home|coming home)\b/i],
  ['morning', /\b(good ?morning|morning|wake ?up|sunrise)\b/i],
  ['relax', /\b(relax|cosy|cozy|chill|evening)\b/i],
];
const sceneKind = (name: string): SceneKind => SCENES.find(([, re]) => re.test(name))?.[0] ?? 'other';

/** Scenes, and the scripts somebody could mean by one. None that would open a door. */
export function scenesOf(s: HassEntities, inRoom: (id: string) => boolean): { id: string; name: string; kind: SceneKind; room: boolean }[] {
  return Object.values(s)
    .filter((e) => /^(scene|script)\./.test(e.entity_id) && e.state !== 'unavailable' && !isGuarded(e.entity_id, s))
    .map((e) => ({ id: e.entity_id, name: friendly(e).replace(/\s+(scene|script|mode)$/i, ''), kind: sceneKind(friendly(e)), room: inRoom(e.entity_id) }))
    .sort((a, b) => byText(a.name, b.name));
}

export const SCENES_ON_HOME = 4;

/**
 * Up to four buttons: the chosen ones, else one scene of each kind that is for the whole home.
 * Never a script by itself: nobody can tell what one does, and "I'm home" may unlock the door.
 */
export function pickScenes(all: ReturnType<typeof scenesOf>, chosen: string[] | undefined): ReturnType<typeof scenesOf> {
  if (chosen) return chosen.flatMap((id) => all.find((x) => x.id === id) ?? []).slice(0, SCENES_ON_HOME);
  const whole = all.filter((x) => x.id.startsWith('scene.') && !x.room && x.name.length <= 24);
  const known = SCENES.flatMap(([kind]) => whole.filter((x) => x.kind === kind).sort((a, b) => a.name.length - b.name.length).slice(0, 1));
  if (known.length) return known.slice(0, SCENES_ON_HOME);
  return whole.slice(0, SCENES_ON_HOME);
}

// ── people ──────────────────────────────────────────────────────────────────

export function peopleWords(people: HassEntity[]): string {
  const known = people.filter((e) => !isBlank(e));
  if (!known.length) return '';
  const home = known.filter((e) => e.state === 'home').map((e) => friendly(e).split(' ')[0]);
  const sure = known.length === people.length;
  if (!home.length) return sure ? 'Nobody is home' : '';
  if (sure && home.length === known.length && home.length > 1) return 'Everyone is home';
  return home.length <= 2 ? `${list(home)} ${home.length === 1 ? 'is' : 'are'} home` : `${countWord(home.length)} are home`;
}

// ── the wall ────────────────────────────────────────────────────────────────

/** How wide each floor is on a page of `n` tiles, so that two short floors share a row where that saves space. */
export function floorSpans(rooms: number[], n: number): { spans: number[]; rows: number; heads: number } {
  const high = (count: number, wide: number) => Math.ceil(count / wide);
  const spans: number[] = [];
  let [rows, heads] = [0, 0];
  for (let i = 0; i < rooms.length; i++) {
    const [a, b] = [rooms[i], rooms[i + 1]];
    heads++;
    let best = { left: 0, rows: b === undefined ? 0 : high(a, n) + high(b, n) };
    if (b !== undefined) for (let left = 1; left < n; left++) {
      const both = Math.max(high(a, left), high(b, n - left));
      if (both < best.rows) best = { left, rows: both };
    }
    if (best.left) { spans.push(best.left, n - best.left); rows += best.rows; i++; } else { spans.push(n); rows += high(a, n); }
  }
  return { spans, rows, heads };
}
