import { useEffect, useState } from 'react';
import type { HassEntity } from '../../types';
import { useHassSource } from '../../hass/context';
import { relativeTime } from '../../util';
import { toMs } from '../../graphs/record';
import { stateWords } from './words';

interface Entry { when: number; text: string; by?: string }
interface Event { when?: number | string; state?: string; message?: string; context_entity_id_name?: string; context_name?: string }

const DAYS = 7;
const SHOW = 6;

/** The last changes, newest first, and what caused them when Home Assistant knows. */
export function LogbookPane({ e }: { e: HassEntity }) {
  const source = useHassSource();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [all, setAll] = useState(false);
  const id = e.entity_id;

  useEffect(() => {
    let live = true;
    setEntries([]);
    if (!source.connection) return;
    const end = Date.now();
    source.connection
      .sendMessagePromise<Event[]>({
        type: 'logbook/get_events',
        start_time: new Date(end - DAYS * 86_400_000).toISOString(),
        end_time: new Date(end).toISOString(),
        entity_ids: [id],
      })
      .then((events) => {
        if (!live) return;
        setEntries((events ?? []).flatMap((x): Entry[] => {
          const when = toMs(x.when);
          if (!Number.isFinite(when) || (x.state == null && !x.message)) return [];
          return [{ when, text: x.state != null ? stateWords(e, x.state) : String(x.message), by: x.context_entity_id_name ?? x.context_name }];
        }).sort((a, b) => b.when - a.when).slice(0, 40));
      })
      .catch(() => { /* no logbook: the list stays away */ });
    return () => { live = false; };
  }, [source, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!entries.length) return null;
  return (
    <section className="sd-part">
      <h3>Last changes</h3>
      <dl className="sd-facts">
        {(all ? entries : entries.slice(0, SHOW)).map((x, i) => (
          <div key={`${x.when}-${i}`}>
            <dt>{x.text}{x.by && <small>by {x.by}</small>}</dt>
            <dd>{relativeTime(new Date(x.when).toISOString())}</dd>
          </div>
        ))}
      </dl>
      {!all && entries.length > SHOW && <button type="button" className="sd-link" onClick={() => setAll(true)}>{entries.length - SHOW} more</button>}
    </section>
  );
}
