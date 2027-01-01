// Orders typed in the find box: "kitchen off", "bedroom 40%", "lock front door". No React here, so it can be tested.
//
// It works like a light switch: nothing here unlocks, opens a way in, or cuts the power of something that must stay on.
// Asked for one of those, it finds the device, and opening stays a slide on its bolt.

import { isGuarded, isWayIn } from '../dashboard/rows/guard';
import type { HassEntities } from '../types';
import { domainOf, friendly, supportsFeature } from '../util';
import { aims, leader, openZones, power, type Command } from './ac';
import type { HomeModel, HomeRoom, Line } from './model';
import { lightsOf, litLamps, placed, placedName, roomsOf } from './now';
import { SAID, wordsIn } from './search';
import { isDead } from './status';
import { bringBack, remember } from './wasOn';

export interface Order { kind: 'do'; key: string; name: string; note: string; run: (s: HassEntities) => Command[] }

type Want = { on: boolean } | { level: number } | { lock: true } | { shut: boolean };
/** Three ways to read it at most: more would be a list to study. */
const MOST = 3;
const SMALL = /^(the|all|in|to|at|set|turn|switch|my|please|percent)$/;
const LAMPS = /^(lights?|lamps?)$/;

/** What is asked, and of what. `null`: these are only words to find something by. */
function read(typed: string): { want: Want; of: string[]; whole: boolean } | null {
  let words = wordsIn(typed);
  const whole = words.some((w) => /^(all|every|everything)$/.test(w));
  words = words.filter((w) => !SMALL.test(w) && w !== 'every' && w !== 'everything');
  const take = (test: RegExp, ends: boolean): string | null => {
    const at = ends && test.test(words[words.length - 1] ?? '') ? words.length - 1 : test.test(words[0] ?? '') ? 0 : -1;
    return at < 0 ? null : words.splice(at, 1)[0];
  };
  const flip = take(/^(on|off)$/, true);
  if (flip) return { want: { on: flip === 'on' }, of: words, whole };
  const level = take(/^\d{1,3}$/, true);
  if (level !== null) return words.length ? { want: { level: Number(level) }, of: words, whole } : null;
  if (take(/^lock$/, false)) return { want: { lock: true }, of: words, whole };
  const move = take(/^(open|close|shut)$/, false);
  return move && words.length ? { want: { shut: move !== 'open' }, of: words, whole } : null;
}

/** How well a name fits: 0 says all of it, 1 begins that way, 9 is something else. */
function fits(of: string[], name: string, also = ''): number {
  const own = wordsIn(name);
  if (of.length === own.length && of.every((w, i) => w === own[i])) return 0;
  const all = [...own, ...wordsIn(also)];
  return of.length && of.every((w) => all.some((x) => x.startsWith(w))) ? 1 : 9;
}

const alive = (s: HassEntities) => (id: string) => !isDead(s[id]);
/** Lights of a room or of the home: off the ones that shine, on the ones that shone last. */
function lamps(lines: Line[], want: Want, s: HassEntities): Command[] {
  const ids = [...new Set(lines.flatMap((l) => l.ids))];
  const lit = litLamps(lines, s);
  const each = (service: string, to: string[], data?: Record<string, unknown>): Command[] => to.map((id) => [service, id, data]);
  if ('on' in want && !want.on || 'level' in want && want.level === 0) { remember(ids, s); return each('light.turn_off', lit); }
  const to = 'level' in want && lit.length ? lit : bringBack(ids, alive(s));
  return each('light.turn_on', to, 'level' in want ? { brightness_pct: Math.min(100, want.level) } : undefined);
}

/** What an order does to one device. Nothing when the device cannot, or must not. */
function oneLine(l: Line, want: Want, s: HassEntities): ((s: HassEntities) => Command[]) | null {
  const id = l.ids[0];
  const e = s[id];
  if (!e || isDead(e)) return null;
  const domain = domainOf(id);
  const all = (service: string, data?: Record<string, unknown>) => () => l.ids.map((x): Command => [`${domain}.${service}`, x, data]);
  if ('lock' in want) return l.kind === 'lock' && !e.attributes.code_format ? all('lock') : null;
  if (l.kind === 'light') return 'shut' in want ? null : (now) => lamps([l], want, now);
  // Shutting a garage is the safe way, as on its own button. Opening one is not for here.
  if (l.kind === 'garage') return 'shut' in want && want.shut && e.state === 'open' ? all('close_cover') : null;
  if (l.ids.some((x) => isGuarded(x, s))) return null;
  if (l.kind === 'cover') {
    if ('shut' in want) return all(want.shut ? 'close_cover' : 'open_cover');
    return 'level' in want && supportsFeature(e, 4) ? all('set_cover_position', { position: Math.min(100, want.level) }) : null;
  }
  if ('shut' in want) return null;
  if (l.kind === 'climate') {
    const zones = l.zones ?? [];
    if ('level' in want) {
      const at = zones.length ? leader(id, zones, s) : e;
      const fine = at && aims(e) && at.attributes.temperature != null && want.level >= Number(at.attributes.min_temp ?? 7) && want.level <= Number(at.attributes.max_temp ?? 35);
      return fine ? () => [['climate.set_temperature', at.entity_id, { temperature: want.level }]] : null;
    }
    const p = power(e);
    // Nobody said which floor: that is a question for its sheet.
    return p && (!want.on || !zones.length || openZones(zones, s).length > 0) ? () => [want.on ? p.on : p.off] : null;
  }
  if (l.kind === 'fan') return 'on' in want ? all(want.on ? 'turn_on' : 'turn_off') : supportsFeature(e, 1) ? all('set_percentage', { percentage: Math.min(100, want.level) }) : null;
  if (!('on' in want)) return null;
  if (l.kind === 'media') return supportsFeature(e, want.on ? 128 : 256) ? all(want.on ? 'turn_on' : 'turn_off') : null;
  return l.kind === 'switch' && /^(switch|input_boolean)$/.test(domain) && !l.quiet ? all(want.on ? 'turn_on' : 'turn_off') : null;
}

const says = (want: Want, name: string, l?: Line): string => {
  if ('lock' in want) return `Lock ${name}`;
  if ('shut' in want) return `${want.shut ? 'Close' : 'Open'} ${name}`;
  if ('on' in want || (want.level === 0 && l?.kind !== 'climate' && l?.kind !== 'cover')) return `Turn ${'on' in want && want.on ? 'on' : 'off'} ${name}`;
  return `Set ${name} to ${want.level}${l?.kind === 'climate' ? '°' : '%'}`;
};

/**
 * The same command for several devices is one call, and every call goes out at once: a jammed lock must not keep
 * the other doors waiting, nor open.
 */
export function atOnce(list: Command[]): [service: string, ids: string[], data?: Record<string, unknown>][] {
  const calls = new Map<string, [string, string[], Record<string, unknown>?]>();
  for (const [service, id, data] of list) {
    const key = `${service} ${JSON.stringify(data ?? '')}`;
    const had = calls.get(key);
    if (had) had[1].push(id); else calls.set(key, [service, [id], data]);
  }
  return [...calls.values()];
}

/** The locks and doors an order shuts. Home Assistant says "done" when it told them, so only they know how it went. */
export const shutBy = (list: Command[], s: HassEntities): string[] => list
  .filter(([service, id]) => service === 'lock.lock' || (service === 'cover.close_cover' && !!s[id] && isWayIn(s[id], s)))
  .map((c) => c[1]);

/** "done" when every one of them says it is shut, "busy" while they may still be at it, or which one is not. */
export function shutSays(ids: string[], s: HassEntities, late: boolean): string {
  const name = (id: string) => (s[id] ? friendly(s[id]) : id);
  const jammed = ids.find((id) => s[id]?.state === 'jammed');
  if (jammed) return `${name(jammed)} is jammed`;
  const left = ids.filter((id) => s[id]?.state !== (domainOf(id) === 'lock' ? 'locked' : 'closed'));
  if (!left.length) return 'done';
  return late ? `${name(left[0])} is not ${domainOf(left[0]) === 'lock' ? 'locked' : 'shut'}` : 'busy';
}

/** What an order is about, for when it cannot be given: "unlock the front door" still finds that door. */
export const subjectOf = (typed: string): string =>
  wordsIn(typed).filter((w) => !SMALL.test(w) && !/^(on|off|un|unlock|lock|open|close|shut|\d{1,3})$/.test(w)).join(' ');

/** The orders somebody can mean by what they typed, the likeliest first. */
export function ordersOf(model: HomeModel, typed: string, s: HassEntities): Order[] {
  const asked = read(typed);
  const scene = wordsIn(typed).join(' ');
  const scenes = scene.length < 3 ? [] : Object.values(s).filter((e) => e.entity_id.startsWith('scene.') && !isDead(e) && !isGuarded(e.entity_id, s) && wordsIn(friendly(e)).join(' ') === scene)
    .slice(0, 1).map((e): Order => ({ kind: 'do', key: `do ${e.entity_id}`, name: friendly(e), note: 'Scene', run: () => [['scene.turn_on', e.entity_id]] }));
  if (!asked) return scenes;
  const { want, whole } = asked;
  const rooms = roomsOf(model);
  const out: { at: number; o: Order }[] = scenes.map((o) => ({ at: 0, o }));
  const put = (at: number, key: string, name: string, note: string, run: Order['run']) => out.push({ at, o: { kind: 'do', key: `do ${key}`, name, note, run } });
  const lights = asked.of.filter((w) => !LAMPS.test(w));

  // Every lock, or every light. Turning every light on is nobody's wish.
  const locks = placed(model, ['lock'], 'all');
  if ('lock' in want && !asked.of.filter((w) => !/^(doors?|up|locks?)$/.test(w)).length) {
    const mine = locks.filter((p) => oneLine(p.line, want, s));
    if (mine.length) put(0, 'locks', mine.length === 1 ? `Lock ${placedName(mine[0])}` : `Lock all ${mine.length} doors`, 'Whole home', (now) => mine.flatMap((p) => oneLine(p.line, want, now)?.(now) ?? []));
  }
  if ('on' in want && !want.on && !lights.length && (whole || asked.of.length)) {
    const every = rooms.flatMap(lightsOf);
    if (every.length) put(0, 'lights', 'Turn off all lights', 'Whole home', (now) => lamps(every, want, now));
  }
  if (!('lock' in want) && !('shut' in want) && lights.length) {
    for (const r of rooms) {
      const at = lightsOf(r).length ? fits(lights, r.name) : 9;
      if (at < 9) put(at, r.id, says(want, `${r.name} lights`), 'Every light in the room', (now) => lamps(lightsOf(r), want, now));
    }
  }
  // "Lights off" is about all of them, and not about the lamp that is called "Lights".
  if (lights.length) {
    const offer = (l: Line, room: HomeRoom | null) => {
      // "Bedroom off" is the room's lights. One of its lamps has to be asked for by name.
      const own = wordsIn(l.name);
      const named = asked.of.some((w) => own.some((x) => x.startsWith(w))) || asked.of.some((w) => wordsIn(`${SAID[l.kind] ?? ''} ${l.zones ? 'ac aircon' : ''}`).includes(w));
      const at = named ? fits(asked.of, l.name, `${room?.name ?? ''} ${SAID[l.kind] ?? ''} ${l.zones ? 'ac aircon' : ''}`) : 9;
      const run = at < 9 ? oneLine(l, want, s) : null;
      if (run) put(at + 1, `${room?.id ?? ''} ${l.key}`, says(want, placedName({ line: l, room }), l), room?.name ?? 'Whole home', (now) => oneLine(l, want, now)?.(now) ?? run(now));
    };
    for (const l of [...model.house, ...model.floors.flatMap((f) => f.climate)]) offer(l, null);
    for (const r of model.floors.flatMap((f) => f.rooms)) for (const l of r.lines) offer(l, r);
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MOST).map((x) => x.o);
}
