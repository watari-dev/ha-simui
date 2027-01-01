// Which rooms and doors a graph lists, by the names Home gives them.

import type { HomeModel, HomeRoom } from '../home/model';

export interface Thing { name: string; ids: string[] }

/** Outside is not a room: it would be the coolest one all winter. */
export const OUTSIDE = /\b(outdoors?|outside|garden|yard|backyard|balcony|patio|terrace|deck|porch|driveway|pool|weather|laneway|garage|shed|attic|loft|cellar|server|cupboard|closet|storage|rack)\b/i;

const roomsIn = (model: HomeModel, only: string | null): HomeRoom[] =>
  model.floors.filter((f) => !only || f.id === only).flatMap((f) => f.rooms).filter((r) => !r.aside);

export const roomsOf = (model: HomeModel, only: string | null): Thing[] =>
  roomsIn(model, only).filter((r) => r.temperatures.length && !OUTSIDE.test(r.name)).map((r) => ({ name: r.name, ids: r.temperatures }));

/** "Window" says which one only inside its own room. */
const BARE = /^(front |back |left |right )?(doors?|windows?|sliding door|slider|garage door|blinds?)( sensor)?( ?\d+)?$/i;

export function doorsOf(model: HomeModel, only: string | null): Thing[] {
  const found = roomsIn(model, only).flatMap((r) => r.lines
    .filter((l) => (l.kind === 'contact' || l.kind === 'garage') && !l.quiet && !r.hiddenLines.includes(l.key))
    .map((l) => ({ room: r.name, name: l.name.replace(/ sensor$/i, ''), ids: l.ids })));
  const names = new Map<string, number>();
  for (const d of found) names.set(d.name, (names.get(d.name) ?? 0) + 1);
  return found.map(({ room, name, ids }) => {
    const own = !/^(front|back) door$/i.test(name) && BARE.test(name);
    const said = name.toLowerCase().includes(room.toLowerCase());
    return { ids, name: !said && (own || names.get(name)! > 1) ? `${room} ${name}` : name };
  });
}
