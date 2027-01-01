import { useMemo } from 'react';
import { useAggregate } from '../hass/context';
import type { HassEntities } from '../types';
import { PlaceContext } from './homeContext';
import { idsOf, placedName, placeOf, type Placed } from './now';
import { LineRow } from './rows';

/** A device away from its room says which room it is in, unless its name does. */
export function PlacedRow({ p }: { p: Placed }) {
  const place = placeOf(p);
  // "Bedroom Window" and not "Window": one plain word says too little outside its room.
  const joined = place !== '' && p.line.kind !== 'media' && !p.line.name.includes(' ');
  const line = useMemo(() => (joined ? { ...p.line, name: placedName(p) } : p.line), [p, joined]);
  return <PlaceContext.Provider value={joined ? '' : place}><LineRow line={line} /></PlaceContext.Provider>;
}

/** Some of `all`, chosen by a rule that reads states. It changes only when the choice does. */
export function useChosen(all: Placed[], rule: (s: HassEntities) => Placed[]): Placed[] {
  const ids = useMemo(() => idsOf(all), [all]);
  const key = useAggregate((s) => rule(s).map((p) => all.indexOf(p)).join(), ids);
  return useMemo(() => (key ? key.split(',').map((i) => all[Number(i)]).filter(Boolean) : []), [key, all]);
}
