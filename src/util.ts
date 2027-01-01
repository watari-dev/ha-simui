import type { HassEntity } from './types';

export function domainOf(entityId: string): string {
  const dot = entityId.indexOf('.');
  return dot < 0 ? entityId : entityId.slice(0, dot);
}

export function friendly(entity: HassEntity): string {
  return (entity.attributes.friendly_name as string | undefined) || entity.entity_id;
}

export function prettyState(state: string): string {
  if (state === 'unknown') return 'No report yet';
  if (state === 'unavailable') return 'Offline';
  return state.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export function formatNumber(n: number): string {
  if (Math.abs(n) >= 100) return Math.round(n).toString();
  const s = n.toFixed(1).replace(/\.0$/, '');
  return s === '-0' ? '0' : s;
}

/** The value of something that moves in steps: a step of 0.01 needs two digits, or a press seems to do nothing. */
export function stepText(n: number, step: number): string {
  const digits = Math.min(4, (String(step).split('.')[1] ?? '').length);
  return digits > 1 || (digits && Math.abs(n) >= 100) ? n.toFixed(digits) : formatNumber(n);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * When Home Assistant starts, everything in it "changes" at once. A door that was open long before
 * then says it opened at that moment, so a time in those minutes says nothing.
 */
let started = [0, 0];
export function noteStart(changed: string[]): void {
  const at = changed.map((x) => Date.parse(x)).filter(Number.isFinite).sort((a, b) => a - b);
  started = [0, 0];
  if (at.length < 40) return;
  const WIDE = 3 * 60_000;
  let best = 0;
  for (let i = 0, j = 0; i < at.length; i++) {
    while (at[i] - at[j] > WIDE) j++;
    if (i - j + 1 > best) { best = i - j + 1; started = [at[j], at[j] + 2 * WIDE]; }
  }
  if (best < at.length * 0.3) started = [0, 0];
}

/** "5 min", "2 hours", "7 months": how long since `iso`. Empty for under 45 seconds, or no date. */
function span(iso: string | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (Number.isNaN(t) || s < 45 || (t >= started[0] && t <= started[1])) return '';
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 || unit === 'min' ? '' : 's'}`;
  const m = Math.max(1, Math.round(s / 60));
  if (m < 60) return say(m, 'min');
  const h = Math.round(m / 60);
  if (h < 24) return say(h, 'hour');
  const d = Math.round(h / 24);
  if (d < 7) return say(d, 'day');
  if (d < 30) return say(Math.round(d / 7), 'week');
  const mo = Math.round(d / 30.4);
  return mo < 12 ? say(mo, 'month') : say(Math.round(d / 365), 'year');
}

/** "2 hours ago". It does not tick by itself: it is worked out when the device changes. */
export function relativeTime(iso: string | undefined, now: number = Date.now()): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return '';
  const s = span(iso, now);
  const t = Date.parse(iso);
  return s ? `${s} ago` : t >= started[0] && t <= started[1] ? '' : 'just now';
}

/** "Open" since March → "Open for 7 months". Only the word while it is fresh. */
export function heldFor(word: string, iso: string | undefined, now: number = Date.now()): string {
  const s = span(iso, now);
  return s ? `${word} for ${s}` : word;
}

/** Air sensors that say 999 have no reading: that is the top of their scale, and usually dust in the opening. */
export const stuck = (e: HassEntity): boolean => /^pm(1|10|25)$/.test(String(e.attributes.device_class)) && Number(e.state) >= 999;

/** Bitwise check against an entity's `supported_features` attribute. */
export function supportsFeature(entity: HassEntity, bit: number): boolean {
  const sf = entity.attributes.supported_features as number | undefined;
  return sf != null && (sf & bit) === bit;
}

/** `randomUUID` is missing on a plain http:// address, which is how many homes open Home Assistant. */
export function uid(): string {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const arrayMove = <T,>(list: T[], from: number, to: number): T[] => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/** One comparer for every list: `localeCompare` builds a new one on each call. */
export const byText = new Intl.Collator(undefined, { numeric: true }).compare;
