import { useMemo } from 'react';
import { useAggregate } from '../hass/context';
import { alarmWords, idsOf, mainDoors, openness, placed, worstAlarm, type Placed } from './now';
import { useLinger } from './useLinger';
import type { HomeModel } from './model';
import { PlacedRow } from './PlacedRow';
import { LineRow } from './rows';
import { list } from './status';

const DOORS = 4;
/** "Living Room, Bedroom and 2 more": where the open ones are. */
export function where(ps: Placed[]): string {
  const names = [...new Set(ps.map((p) => p.room?.name ?? p.line.name))];
  return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : list(names);
}

/**
 * The front door and the garage, always in the same place: the two people press. Another lock that is open
 * joins them. Doors that only have a sensor are one line of words, unless there is nothing else.
 */
export function DoorsCard({ model, most = DOORS, onAll, onOpen }: { model: HomeModel; most?: number; onAll: () => void; onOpen: (id: string) => void }) {
  const all = useMemo(() => placed(model, ['lock', 'garage', 'contact'], 'all'), [model]);
  const ids = useMemo(() => idsOf(all), [all]);
  const at = useAggregate((s) => all.map((p) => openness(p, s)).join(''), ids);
  const main = useMemo(() => mainDoors(all).map((p) => all.indexOf(p)), [all]);
  const recent = useLinger(all.flatMap((p, i) => (Number(at[i]) < 8 && (!main.length || p.line.kind !== 'contact') ? `${i}:${at[i]}` : [])).join(), all, most);
  const { alarms } = model.watch;
  const alarm = useAggregate((s) => worstAlarm(alarms, s) ?? '', alarms);
  const says = useAggregate((s) => (alarm ? alarmWords(s[alarm]) : ''), [alarm]);
  const shown = [...main, ...recent.filter((i) => !main.includes(i))].slice(0, Math.max(most, main.length));

  if (!shown.length && !all.length) {
    // An alarm, and no door that says whether it is open.
    const line = model.house.find((l) => l.ids[0] === alarm);
    return line ? <section className="sh-room"><h2><b>Alarm</b></h2><div className="sh-card"><LineRow line={line} /></div></section> : null;
  }
  const left = all.map((_, i) => i).filter((i) => !shown.includes(i));
  const count = (test: (n: number) => boolean) => left.filter((i) => test(Number(at[i]))).length;
  const [open, shut, gone] = [count((n) => n < 8), count((n) => n === 9), count((n) => n === 8)];
  const say = (word: string, test: (n: number) => boolean) => (count(test) ? `${word}: ${where(left.filter((i) => test(Number(at[i]))).map((i) => all[i]))}` : '');
  const rest = [
    ...(main.length ? [say('Unlocked', (n) => n === 0), say('Open', (n) => n > 0 && n < 8)] : [open ? `${open} more ${open === 1 ? 'is' : 'are'} open` : '']),
    shut && !(main.length && open) ? `${shut} ${shown.length ? 'more ' : ''}${shut === 1 ? 'is' : 'are'} shut` : '',
    gone ? `${gone} offline` : '',
  ].filter(Boolean).join('. ');
  return (
    <section className="sh-room">
      <h2><b>Doors</b>{says && <button type="button" className="sh-link" onClick={() => onOpen(alarm)}>{says}</button>}</h2>
      <div className="sh-card">
        {shown.map((i) => <PlacedRow key={all[i].line.key} p={all[i]} />)}
        {rest && <button type="button" className={`sh-quiet${shown.length ? ' is-in' : ''}${open ? ' is-said' : ''}`} onClick={onAll}>{rest}</button>}
      </div>
    </section>
  );
}
