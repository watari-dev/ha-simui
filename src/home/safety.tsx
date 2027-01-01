// Water, smoke and gas: sensors nobody presses, and everybody wants to know the state of.

import { useMemo } from 'react';
import { Droplets, Ear, Flame } from 'lucide-react';
import { useAggregate } from '../hass/context';
import type { HassEntities } from '../types';
import { beepOf, earOf, hazardOf, spotOf } from './hazard';
import type { HomeModel, Line } from './model';
import { Disc, Row } from './Row';
import { ICON } from './rowTypes';
import { isBlank, list } from './status';

function Kind({ name, ids }: { name: string; ids: string[] }) {
  const line = useMemo<Line>(() => ({ key: `safety:${name}`, kind: 'contact', name, ids }), [name, ids]);
  const said = useAggregate((s: HassEntities) => {
    const on = ids.filter((id) => s[id]?.state === 'on').map((id) => spotOf(s[id]));
    const gone = ids.filter((id) => isBlank(s[id])).map((id) => (s[id] ? spotOf(s[id]) : id));
    if (on.length) return `!Found at ${list(on)}`;
    return gone.length ? `${gone.length > 3 ? `${gone.length} of ${ids.length} sensors` : list(gone)} offline` : `Nothing found, ${ids.length} sensor${ids.length === 1 ? '' : 's'}`;
  }, ids);
  const hot = said.startsWith('!');
  const Icon = name === 'Water' ? Droplets : Flame;
  return <Row line={line} className={hot ? 'is-hot' : ''} lead={<Disc on={false} label=""><Icon {...ICON} /></Disc>} state={hot ? said.slice(1) : said} />;
}

/** Cameras that listen for the beep. Never "nothing found": they would not notice smoke. */
function Ears({ ids }: { ids: string[] }) {
  const line = useMemo<Line>(() => ({ key: 'safety:heard', kind: 'contact', name: 'Alarm sounds', ids }), [ids]);
  const said = useAggregate((s: HassEntities) => {
    const on = ids.filter((id) => s[id]?.state === 'on');
    if (on.length) return `!${beepOf(s[on[0]])} alarm heard at ${list([...new Set(on.map((id) => earOf(s[id])))])}`;
    const ears = new Set(ids.filter((id) => !isBlank(s[id])).map((id) => earOf(s[id]))).size;
    return ears ? `None heard, ${ears} camera${ears === 1 ? '' : 's'} listening` : 'No camera is listening';
  }, ids);
  const hot = said.startsWith('!');
  return <Row line={line} className={hot ? 'is-hot' : ''} lead={<Disc on={false} label=""><Ear {...ICON} /></Disc>} state={hot ? said.slice(1) : said} />;
}

/** One line for each kind, however many sensors there are. A tap lists them. */
export function SafetyRows({ model, states }: { model: HomeModel; states: () => HassEntities }) {
  const kinds = useMemo(() => {
    const s = states();
    const by = new Map<string, string[]>();
    for (const id of [...model.watch.water, ...model.watch.smoke]) { const k = hazardOf(s[id]); by.set(k, [...(by.get(k) ?? []), id]); }
    return [...by];
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{kinds.map(([name, ids]) => <Kind key={name} name={name} ids={ids} />)}{model.watch.heard.length > 0 && <Ears ids={model.watch.heard} />}</>;
}
