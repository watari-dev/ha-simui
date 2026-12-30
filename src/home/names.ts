// Turning Home Assistant names into the short names a person would use.
//
// "Living Room Downlights Group" in the Living Room is just "Downlights". Every
// name on Home goes through here, so the rules live in one place.

/** Status lights on hardware (access points, sensors, switches): never a lamp. */
const STATUS_LIGHT =
  /\b(status|sensor|indicator|poe|ap|led ring|backlight|router|switch\s*#?\d*|esp32|screen)\b.*\b(led|light|screen)s?\b|\bscreen$|\bstatus led\b/i;

export function isStatusLight(name: string): boolean {
  return STATUS_LIGHT.test(name);
}

/** Words that say how a thing is wired up, not what it is. */
const PLUMBING = /\b(rgb(?:w{1,2}|cct)?|hue\s+group|group|gpo|switch(?:es)?|state|outlet|plug)\b/gi;
const VAGUE = /^(secondar(?:y|ies)(?: lights)?|lights?|all|main|)$/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tidy = (s: string) => s.replace(/\s{2,}/g, ' ').replace(/^[\s\-–:,']+|[\s\-–:,]+$/g, '');

/** Drop the room name from the front of a device name ("Kitchen Downlights" → "Downlights"). */
export function withoutRoom(name: string, room: string): string {
  const cut = name.replace(new RegExp(`^${escape(room)}('s)?\\b`, 'i'), '');
  if (cut !== name) return tidy(cut);
  // "First Floor Stairs Lights" in the "First Floor Hallway": drop the two words they share.
  const n = name.split(' ');
  const r = room.toLowerCase().split(' ');
  let same = 0;
  while (same < r.length && n[same]?.toLowerCase() === r[same]) same++;
  return same >= 2 && same < n.length ? tidy(n.slice(same).join(' ')) : tidy(name);
}

/**
 * The name shown on a line. `fallback` is used when nothing is left, e.g. a light
 * that is simply called "Kitchen".
 */
export function lineName(name: string, room: string, fallback: string): string {
  let n = withoutRoom(name, room);
  const bare = tidy(n.replace(PLUMBING, ' '));
  if (bare) n = bare;
  // Some integrations send device and entity name together: "Awning Garden Awning".
  n = tidy(n.replace(new RegExp(`\\b${escape(room)}\\b`, 'gi'), ' '));
  n = n.split(' ').filter((w, i, all) => all.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i).join(' ');
  if (!n || n.toLowerCase() === room.toLowerCase()) n = fallback;
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/** True for names that say nothing about which lamp it is. */
export function isVague(name: string): boolean {
  return VAGUE.test(tidy(name.replace(PLUMBING, ' ')));
}

/** Singular, lower-case, without numbers or sides: what makes two bulbs "the same kind". */
export function stem(name: string, room: string): string {
  return tidy(
    withoutRoom(name, room)
      .toLowerCase()
      .replace(PLUMBING, ' ')
      .replace(/\b(left|right|front|back|rear|top|bottom|north|south|east|west|centre|center|middle)\b/g, ' ')
      .replace(/#?\b\d+\b|\b[a-z]?\d+\b|\bx{0,2}l\b/g, ' '),
  ).replace(/s$/, '');
}

/** What tells two of the same kind apart: "sonos 2" → "2". */
export const whichOne = (name: string): string =>
  (name.toLowerCase().match(/\b(left|right|front|back|rear|top|bottom|north|south|east|west)\b|\d+/g) ?? []).join(' ');

export function lastWord(s: string): string {
  const parts = s.split(' ').filter(Boolean);
  return (parts[parts.length - 1] ?? '').replace(/s$/, '');
}

/** "downlight" → "Downlights": the name of a set we grouped ourselves. */
export function plural(s: string): string {
  const n = tidy(s);
  if (!n) return '';
  const p = /(s|x|ch|sh)$/i.test(n) ? n : `${n}s`;
  return p.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const countWord = (n: number): string => WORDS[n] ?? String(n);
