import { useMemo } from 'react';
import { useAggregate, useCallService, useHassSource } from '../hass/context';
import type { HassEntities } from '../types';
import { lampColor } from './lampColor';
import type { HomeRoom, Line } from './model';
import { lightsOf } from './now';
import { canDim } from './rows';
import { isDead, markOf } from './status';
import { useLinger } from './useLinger';
import { bringBack, remember } from './wasOn';

/** Rooms with a light on, and for a minute the ones that had one. */
export function useLitRooms(rooms: HomeRoom[], most: number): { shown: HomeRoom[]; lit: HomeRoom[] } {
  const ids = useMemo(() => rooms.flatMap((r) => lightsOf(r).flatMap((l) => l.ids)), [rooms]);
  const said = useAggregate((s) => rooms.flatMap((r, i) => (lightsOf(r).some((l) => markOf(l, s) === 'a') ? `${i}:0` : [])).join(), ids);
  const at = useLinger(said, rooms, most);
  return { shown: at.map((i) => rooms[i]), lit: said ? said.split(',').map((x) => rooms[Number(x.split(':')[0])]) : [] };
}

const litIds = (lines: Line[], s: HassEntities) => lines.flatMap((l) => l.ids).filter((id) => s[id]?.state === 'on');

/** All the lights of a room as one lamp. The slider moves the ones that are on. */
export function useRoomLights(room: HomeRoom) {
  const source = useHassSource();
  const call = useCallService();
  const lines = useMemo(() => lightsOf(room), [room]);
  const ids = useMemo(() => lines.flatMap((l) => l.ids), [lines]);
  const said = useAggregate((s) => {
    const on = litIds(lines, s).map((id) => s[id]!);
    const dims = on.filter((e) => canDim(e) && e.attributes.brightness != null);
    const mean = dims.reduce((n, e) => n + Number(e.attributes.brightness), 0) / dims.length;
    const could = on.length ? dims.length > 0 : ids.some((id) => s[id] && !isDead(s[id]) && canDim(s[id]));
    return [
      lines.filter((l) => markOf(l, s) === 'a').length,
      on.length ? (dims.length ? Math.max(1, Math.round((mean / 255) * 100)) : 100) : 0,
      could ? 1 : 0,
      ids.every((id) => isDead(s[id])) ? 1 : 0,
      lampColor(dims[0] ?? on[0]),
    ].join('|');
  }, ids).split('|');
  const [lit, level] = [Number(said[0]), Number(said[1])];

  const send = (service: string, to: string[], data?: Record<string, unknown>): Promise<boolean> =>
    Promise.resolve(call('light', service, data, { entity_id: to })).then(() => true, () => false);
  /** The lamps a command is for: the lit ones, else the last lit ones, else all of them. */
  const target = () => {
    const states = source.getStates();
    const on = litIds(lines, states);
    if (on.length) { remember(ids, states); return on; }
    return bringBack(ids, (id) => !isDead(states[id]));
  };
  return {
    lines, ids, lit, level, dims: said[2] === '1', dead: said[3] === '1', color: said[4],
    /** Pressed twice before Home Assistant answered, the second press counts: so it says what it wants. */
    flip: (on = !lit) => send(on ? 'turn_on' : 'turn_off', target()),
    set: (v: number) => (v > 0 ? send('turn_on', target(), { brightness_pct: v }) : send('turn_off', target())),
  };
}
