// Water, smoke and gas, in words.

import type { HassEntity } from '../types';
import { friendly } from '../util';
import { plainName } from './names';

const WHAT: Record<string, string> = { moisture: 'Water', smoke: 'Smoke', carbon_monoxide: 'Carbon monoxide', gas: 'Gas' };
export const hazardOf = (e: HassEntity | undefined): string => WHAT[String(e?.attributes.device_class)] ?? 'Danger';

const TAIL = /\s*\b(water|flood|leak|moisture|smoke|co|carbon monoxide|gas|alarm|sensor|detector|detected)$/i;
/** "Kitchen Sink 1 Flood Sensor Flood" is at Kitchen Sink 1. */
export function spotOf(e: HassEntity): string {
  let n = plainName(friendly(e));
  while (TAIL.test(n)) n = n.replace(TAIL, '');
  return n.trim();
}

/** A camera that knows the beep of a smoke alarm. It hears an alarm; it does not smell smoke, and must never look as if it did. */
const BEEP = /\b(smoke|co|carbon monoxide)\b.*\balarm\b/i;
const GAS = /^(smoke|carbon_monoxide|gas)$/;
export const isBeep = (e: HassEntity): boolean => GAS.test(String(e.attributes.device_class)) || BEEP.test(friendly(e));
export const beepOf = (e: HassEntity): string => (/smoke/i.test(`${e.attributes.device_class} ${friendly(e)}`) ? 'Smoke' : 'Carbon monoxide');
export const earOf = (e: HassEntity): string => spotOf(e).replace(/\s*\bcamera$/i, '');
export const beepSay = (e: HassEntity): string => `${beepOf(e)} alarm heard at ${earOf(e)}`;

export const hazardSay = (e: HassEntity): string => { const at = spotOf(e); return at ? `${hazardOf(e)} at ${at}` : `${hazardOf(e)} alarm has gone off`; };
