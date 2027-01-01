import { memo, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { HassEntity } from '../../types';
import { useDeviceFacts } from './DeviceInfo';
import { HistoryPane } from './HistoryPane';
import { LogbookPane } from './LogbookPane';
import { plainAttributes } from './words';

export interface MoreProps {
  e: HassEntity;
  /** Attributes the sheet already shows. */
  omit?: readonly string[];
  /** What the device measures now: its line is drawn instead of on and off. */
  now?: number | null;
  unit?: string;
  title?: string;
  /** The sheet has its own chart, or a history makes no sense. */
  noHistory?: boolean;
  noChanges?: boolean;
}

/** One closed line. Nothing in it is asked for until it opens. */
export const MoreDetails = memo(function MoreDetails(props: MoreProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="sd-more">
      <button type="button" className={`sd-moreline${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        More details<ChevronDown size={17} aria-hidden />
      </button>
      <div id={id} hidden={!open}>{open && <Inside {...props} />}</div>
    </div>
  );
});

function Inside({ e, omit = [], now, unit, title, noHistory, noChanges }: MoreProps) {
  const device = useDeviceFacts(e.entity_id);
  const changed = Date.parse(e.last_changed);
  const facts: [string, string][] = [
    ...(Number.isFinite(changed) ? [['Last change', new Date(changed).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })] as [string, string]] : []),
    ...device,
    ...plainAttributes(e, omit),
  ];
  return (
    <div className="sd-inside">
      {!noHistory && <HistoryPane e={e} now={now} unit={unit} title={title} />}
      {!noChanges && <LogbookPane e={e} />}
      <section className="sd-part">
        <dl className="sd-facts">
          {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          <div><dt>Name in Home Assistant</dt><dd className="sd-id">{e.entity_id}</dd></div>
        </dl>
      </section>
    </div>
  );
}
