// Which cameras a home has, and what belongs to each: its motion and doorbell sensors
// (the same device) and the locks in the same room. Built with the Home model, so only
// when an entity is added or removed.

import type { HassEntities, HassEntity } from '../types';
import type { RawRegistry } from '../dashboard/areas';
import type { HomeRoom, Line } from '../home/model';
import { lineName } from '../home/names';
import { domainOf, friendly } from '../util';

export interface CameraInfo {
  id: string;
  /** Says which camera it is anywhere: "Front door". */
  name: string;
  /** Says which one it is inside its room: "Camera". */
  short: string;
  room: string | null;
  roomId: string | null;
  /** Hidden from Home, by itself or with its room. */
  hidden: boolean;
  doorbell: boolean;
  /** Entities on the same device that tell about movement, and about the bell. */
  motion: string[];
  ring: string[];
  /** Locks in the same room, for the live view. */
  locks: Line[];
}

/** Integrations offer one lens several times over: "High resolution channel", "Fluent". */
const QUALITY = /\b(high|medium|low|main|sub|fluent|balanced|clear|hd|sd|resolution|quality|stream|channel)\b/gi;
const CAMERA = /\s*\bcam(era)?\b\s*$/i;
const BELL = /doorbell|\bding\b|visitor|\bring(ing)?\b/i;

/** `cameras` are the ones worth showing. Order: as in the rooms, then the rest. */
export function camerasOf(
  cameras: HassEntity[], states: HassEntities, registry: RawRegistry | null, rooms: HomeRoom[],
  /** Names the owner gave, by entity. */
  own: Record<string, string> = {},
): CameraInfo[] {
  if (!cameras.length) return [];
  const deviceOf = new Map(registry?.entities.map((e) => [e.entity_id, e.device_id]));
  const mates = new Map<string, HassEntity[]>(cameras.flatMap((c) => { const d = deviceOf.get(c.entity_id); return d ? [[d, []]] : []; }));
  for (const [id, d] of deviceOf) if (d && states[id]) mates.get(d)?.push(states[id]);

  const roomOf = new Map(rooms.flatMap((r) => r.lines.flatMap((l) => (l.kind === 'camera' ? [[l.key, r] as const] : []))));
  const order = [...roomOf.keys()];
  const rank = (id: string) => (order.indexOf(id) + 9999) % 9999;
  const seen = new Set<string>();

  return [...cameras].sort((a, b) => rank(a.entity_id) - rank(b.entity_id)).flatMap((e): CameraInfo[] => {
    const id = e.entity_id;
    const device = deviceOf.get(id);
    if (device) {
      const lens = `${device} ${friendly(e).replace(QUALITY, '').replace(/\s+/g, ' ').trim().toLowerCase()}`;
      if (seen.has(lens)) return [];
      seen.add(lens);
    }
    const room = roomOf.get(id);
    const near = (device && mates.get(device)) || [];
    const kind = (x: HassEntity) => String(x.attributes.device_class ?? '');
    const sensor = (x: HassEntity) => ['binary_sensor', 'event'].includes(domainOf(x.entity_id));
    const ring = near.filter((x) => sensor(x) && (kind(x) === 'doorbell' || BELL.test(`${x.entity_id} ${friendly(x)}`.replace(friendly(e), '')) && !/motion|occupancy/.test(kind(x))));
    const motion = near.filter((x) => sensor(x) && !ring.includes(x) && /^(motion|occupancy)$/.test(kind(x)));
    return [{
      id,
      name: own[id] || friendly(e).replace(CAMERA, '') || friendly(e),
      short: own[id] ? own[id] : room ? lineName(friendly(e), room.name, 'Camera').replace(CAMERA, '') || 'Camera' : friendly(e),
      room: room?.name ?? null,
      roomId: room?.id ?? null,
      hidden: !!room && (room.hidden || room.hiddenLines.includes(id)),
      doorbell: ring.length > 0 || /doorbell/i.test(friendly(e)),
      motion: motion.map((x) => x.entity_id),
      ring: ring.map((x) => x.entity_id),
      locks: room?.lines.filter((l) => l.kind === 'lock').slice(0, 2) ?? [],
    }];
  });
}

/** A camera the Home model leaves out, such as one put on a page by hand. */
export const loneCamera = (e: HassEntity): CameraInfo => ({
  id: e.entity_id, name: friendly(e), short: friendly(e), room: null, roomId: null,
  hidden: false, doorbell: false, motion: [], ring: [], locks: [],
});
