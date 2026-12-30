// The owner's own order and names, laid over what Home Assistant says about a room.
// Everything here is optional on the saved room, so older saved homes keep loading, and a
// device that is new or renamed in Home Assistant still shows up.

import type { Room } from '../dashboard/types';
import type { Line } from './model';

/** What `arranged` reads from a saved room. */
type RoomLook = Pick<Room, 'label' | 'lineOrder' | 'lineNames'>;
export type ArrangedRoom = Room;

export function arranged<T extends { name: string; lines: Line[] }>(look: RoomLook, room: T): T {
  const { label, lineOrder, lineNames } = look;
  if (!label && !lineOrder?.length && !lineNames) return room;
  const at = new Map(lineOrder?.map((k, i) => [k, i]));
  const place = (l: Line) => at.get(l.key) ?? at.size;
  const lines = at.size ? [...room.lines].sort((a, b) => place(a) - place(b)) : room.lines;
  return {
    ...room,
    name: label || room.name,
    lines: lineNames ? lines.map((l) => (lineNames[l.key] ? { ...l, name: lineNames[l.key] } : l)) : lines,
  };
}
