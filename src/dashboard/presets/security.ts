// The Security page, for people who edit it: what needs a look, the alarm, then every
// lock, door and window, with the open ones first.
import type { Block } from '../types';
import type { HassEntity } from '../../types';
import type { PresetContext, StripPill, Surface } from './index';
import { blockId, isHere, ofDomain, isPrimary } from './index';
import { attentionIds } from '../rows/words';
import { domainOf } from '../../util';

// The kinds of sensor that belong here.
const DOOR_CLASSES = new Set(['door', 'garage_door', 'window', 'opening']);
const HAZARD_CLASSES = new Set(['smoke', 'gas', 'carbon_monoxide']);
const LEAK_CLASSES = new Set(['moisture']);

function isSecurityBinary(e: HassEntity): boolean {
  if (domainOf(e.entity_id) !== 'binary_sensor' || !isHere(e)) return false;
  const dc = e.attributes.device_class as string | undefined;
  return !!dc && (DOOR_CLASSES.has(dc) || HAZARD_CLASSES.has(dc) || LEAK_CLASSES.has(dc));
}

/** Is this cover an exterior/entry cover worth treating as a security boundary? */
function isSecurityCover(e: HassEntity): boolean {
  if (!isHere(e)) return false;
  const dc = e.attributes.device_class as string | undefined;
  const hay = `${e.entity_id} ${(e.attributes.friendly_name as string) ?? ''}`.toLowerCase();
  return dc === 'garage' || dc === 'door' || /garage|gate|front|back|exterior|entry/.test(hay);
}

export function buildSecurity(ctx: PresetContext): Surface {
  const { states, registry } = ctx;

  // Curation gate (TODO Tier A): ofDomain already curates; gate the direct binary
  // scan + covers too so hidden/diagnostic sensors never reach the status board.
  const locks = ofDomain(states, 'lock', registry).filter(isHere);
  const alarms = ofDomain(states, 'alarm_control_panel', registry).filter(isHere);
  const covers = ofDomain(states, 'cover', registry).filter(isSecurityCover);
  const binaries = Object.values(states).filter(
    (e) => isSecurityBinary(e) && isPrimary(e.entity_id, e, registry),
  );

  // The full watched set: sort unsecured first (securityStatus is pure).
  const all: HassEntity[] = [...alarms, ...locks, ...covers, ...binaries];
  const surface: Surface = { blocks: [] };
  if (!all.length) return surface;

  const allIds = all.map((e) => e.entity_id);
  const attn = attentionIds(states, allIds);
  const attnSet = new Set(attn);

  // StatusStrip: a conditional pill that mounts only while something is unsecured,
  // plus a "Lock all" action when there are locks to act on.
  const strip: StripPill[] = [];
  if (alarms.length) {
    strip.push({
      kind: 'conditional',
      icon: 'alert-triangle',
      label: 'Triggered',
      accent: 'down',
      visibleWhen: { entity: alarms[0].entity_id, state: 'triggered' },
    });
  }
  if (locks.length) {
    strip.push({
      kind: 'action',
      icon: 'lock',
      label: 'Lock all',
      accent: 'green',
      action: { action: 'call-service', service: 'lock.lock', target: { entity_id: locks.map((e) => e.entity_id) } },
    });
  }
  if (strip.length) surface.statusStrip = strip;

  surface.blocks.push({
    id: blockId('security-attention'),
    type: 'attention',
    entityIds: allIds,
    span: 'full',
  });

  for (const a of alarms) {
    surface.blocks.push({
      id: blockId('security-alarm', a.entity_id),
      type: 'hero',
      title: (a.attributes.friendly_name as string) ?? a.entity_id,
      entityIds: [a.entity_id],
      span: 'full',
    });
  }

  const boardEnts = [...locks, ...covers, ...binaries];
  const boardIds = boardEnts
    .map((e) => e.entity_id)
    .sort((x, y) => (attnSet.has(y) ? 1 : 0) - (attnSet.has(x) ? 1 : 0));
  if (boardIds.length) {
    surface.blocks.push(board('Doors & locks', boardIds));
  }
  const doors = [...binaries.filter((e) => DOOR_CLASSES.has(String(e.attributes.device_class))), ...covers].map((e) => e.entity_id);
  if (doors.length) {
    surface.blocks.push({ id: blockId('security-openings'), type: 'card', title: 'Doors and windows, last 24 hours', entityIds: doors, span: 'full', options: { graph: 'doors' } } as Block);
  }

  return surface;
}

function board(title: string, entityIds: string[]): Block {
  return {
    id: blockId('security-board', title),
    type: 'group',
    title,
    tile: 'statusboard',
    entityIds,
    span: 'full',
  };
}
