// From many entities to a few lines.
//
// A real room can hold 24 light entities: the bulbs, a Home Assistant group of the
// bulbs, the Hue bridge's copy of that group, a group of groups, and the status LED on
// the access point. A person sees three things: the downlights, the TV strip and the
// floor lamp. `curate` finds those three. It works on lights and covers alike.

import type { HassEntities, HassEntity } from '../types';
import { friendly } from '../util';
import { isVague, lastWord, lineName, plural, stem } from './names';

export interface Curated {
  /** Stable key: the entity id, or `set:<kind>` for a set made here. */
  key: string;
  name: string;
  /** What a command is sent to. One group entity, or several devices. */
  ids: string[];
}

/** Every real device behind an entity, following groups of groups. */
export function leavesOf(id: string, states: HassEntities, seen = new Set<string>()): string[] {
  if (seen.has(id)) return [];
  seen.add(id);
  const members = states[id]?.attributes.entity_id as string[] | undefined;
  if (!Array.isArray(members) || members.length === 0) return [id];
  return [...new Set(members.flatMap((m) => leavesOf(m, states, seen)))];
}

interface Node {
  e: HassEntity;
  leaves: string[];
  group: boolean;
}

/** "Lamp 2", "Bedside Left": one of several. */
export const NUMBERED = /\d|\b(left|right)\b/i;

const sig = (leaves: string[]) => [...leaves].sort().join('|');

/** Of several entities for the same bulbs, keep the one with the best name. */
function nameScore(n: Node, room: string): number {
  const name = friendly(n.e);
  let score = 0;
  if (isVague(lineName(name, room, ''))) score += 8;
  if (/\bhue\b|secondar|\ball\b/i.test(name)) score += 4;
  if (n.leaves.length === 1 && n.group) score += 2; // a group of one: use the lamp itself
  return score;
}

/** The members are one kind of thing: "Downlight 1…4", or "Bedside Lamp Left/Right". */
function kindOf(n: Node, states: HassEntities, room: string): string | null {
  if (n.leaves.length < 2) return null;
  const stems = n.leaves.map((id) => stem(states[id] ? friendly(states[id]) : id.split('.')[1].replace(/_/g, ' '), room));
  if (new Set(stems).size === 1 && stems[0]) return stems[0];
  const words = new Set(stems.map(lastWord));
  const [only] = words;
  return words.size === 1 && only ? only : null;
}

export function curate(entities: HassEntity[], states: HassEntities, room: string, noun: string): Curated[] {
  const present = new Set(entities.map((e) => e.entity_id));
  const nodes: Node[] = entities.map((e) => {
    const leaves = leavesOf(e.entity_id, states);
    return { e, leaves, group: leaves[0] !== e.entity_id };
  });

  // 1. One entity per set of bulbs.
  const bySet = new Map<string, Node>();
  for (const n of nodes) {
    const k = sig(n.leaves);
    const had = bySet.get(k);
    if (!had || nameScore(n, room) < nameScore(had, room)) bySet.set(k, n);
  }
  const unique = [...bySet.values()];

  const out: Curated[] = [];
  const taken = new Set<string>();
  const free = (n: Node) => n.leaves.every((l) => !taken.has(l));
  const take = (n: Node) => {
    n.leaves.forEach((l) => taken.add(l));
    taken.add(n.e.entity_id);
    out.push({ key: n.e.entity_id, name: lineName(friendly(n.e), room, noun), ids: [n.e.entity_id] });
  };

  // 2. Groups of one kind, biggest first.
  const groups = unique.filter((n) => n.group && n.leaves.length > 1);
  const kinds = new Map(groups.map((g) => [g, kindOf(g, states, room)]));
  groups
    .filter((g) => kinds.get(g))
    .sort((a, b) => b.leaves.length - a.leaves.length)
    .forEach((g) => { if (free(g)) take(g); });

  // 3. Mixed groups. A small one opens up into its parts; a big one stays one line.
  groups
    .filter((g) => !kinds.get(g))
    .sort((a, b) => a.leaves.length - b.leaves.length)
    // Members hidden in Home Assistant can't be shown one by one: the group speaks for them.
    .forEach((g) => { if ((g.leaves.length > 4 || !g.leaves.every((l) => present.has(l))) && free(g)) take(g); });

  // 4. What is left: single devices. Numbered siblings become one set.
  const singles = unique.filter((n) => !taken.has(n.e.entity_id) && n.leaves.length === 1 && free(n));
  const byStem = new Map<string, Node[]>();
  for (const n of singles) {
    const k = stem(friendly(n.e), room) || n.e.entity_id;
    byStem.set(k, [...(byStem.get(k) ?? []), n]);
  }
  for (const [kind, list] of byStem) {
    if (list.length === 1) { take(list[0]); continue; }
    // A group that lost its member list sits beside its own bulbs ("Downlights" next to
    // "Downlight 1" and "Downlight 2"). It is the only plural without a number, so it speaks
    // for all of them. "Lamp", "Lamp 2" and "Lamp 3" are just three lamps.
    const plain = list.filter((n) => !NUMBERED.test(friendly(n.e)));
    const whole = plain.length === 1 && list.length > 2 && (plain[0].e.attributes.is_hue_group || /s\s*(group)?$/i.test(friendly(plain[0].e))) ? plain[0] : null;
    if (whole) { take(whole); continue; }
    out.push({ key: `set:${kind}`, name: plural(kind), ids: list.map((n) => n.e.entity_id).filter((id) => present.has(id)) });
  }

  // 5. Two lines may not share a name.
  const seen = new Map<string, number>();
  for (const l of out) seen.set(l.name, (seen.get(l.name) ?? 0) + 1);
  return out.map((l) => {
    if ((seen.get(l.name) ?? 0) < 2 || !states[l.key]) return l;
    return { ...l, name: friendly(states[l.key]) };
  });
}
