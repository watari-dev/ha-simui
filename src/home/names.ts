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

/** Built once per room: a home has thousands of names, and making a pattern costs more than using it. */
const patterns = new Map<string, { front: RegExp; any: RegExp }>();
function patternsOf(room: string) {
  let p = patterns.get(room);
  if (!p) patterns.set(room, (p = { front: new RegExp(`^${escape(room)}('s)?\\b`, 'i'), any: new RegExp(`\\b${escape(room)}\\b`, 'gi') }));
  return p;
}

/** Drop the room name from the front of a device name ("Kitchen Downlights" → "Downlights"). */
export function withoutRoom(name: string, room: string): string {
  const cut = name.replace(patternsOf(room).front, '');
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
  if (room) n = tidy(n.replace(patternsOf(room).any, ' ')); // no room matches between any two letters
  // Only a word said twice in a row: "Left Window, Left Blind" needs both.
  n = n.split(' ').filter((w, i, all) => w.toLowerCase() !== all[i - 1]?.toLowerCase()).join(' ');
  if (!n || n.toLowerCase() === room.toLowerCase()) n = fallback;
  return capital(n);
}

/** A name that begins with a capital. "iRobot" and "eWeLink" are written that way. */
export const capital = (n: string): string => (/^[a-z][A-Z]/.test(n) ? n : n.charAt(0).toUpperCase() + n.slice(1));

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

/**
 * A sensor's name without the words for its wiring: "Front Door Contact Sensor" is the front
 * door, and "QEMU Media (104) Health" is the machine called Media.
 */
export function plainName(name: string, deviceClass?: unknown): string {
  let n = name
    .replace(/^(?:qemu|lxc)\s+(.+?)(?:\s*\(\d+\))?(?:\s+(?:health|status|state|running))?$/i, '$1')
    .replace(/\b((\w+) sensor) \2$/i, '$1') // "Sink Flood Sensor Flood"
    .replace(/\b(\w+) \1$/i, '$1'); // "Porch Doorbell Doorbell"
  if (/^(door|window|garage_door|opening)$/.test(String(deviceClass))) n = n.replace(/\s*\b(contact|position|open(ing)?)?\s*sensor$/i, '');
  if (/^(power|energy)$/.test(String(deviceClass))) n = n.replace(/\s+(switch|gpo|outlet|plug|socket)(?=\s+(power|energy)\b)/i, '');
  return tidy(n) || name;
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
