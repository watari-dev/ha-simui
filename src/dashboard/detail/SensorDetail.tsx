import type { HassEntity } from '../../types';
import { SensorGraph } from '../../graphs/SensorGraph';
import '../../graphs/graphs.css';
import { friendly, stuck } from '../../util';
import { Body, Headline } from './parts';
import { HistoryPane } from './HistoryPane';
import { DoorScene } from './scenes';
import { dateWords, isGone, reading, withUnit } from './words';

/** The number once, one chart, one choice of range. */
export function SensorDetail({ e }: { e: HassEntity }) {
  const unit = String(e.attributes.unit_of_measurement ?? '');
  const kind = String(e.attributes.device_class ?? '');
  const n = e.state.trim() === '' ? NaN : Number(e.state);
  const numeric = Number.isFinite(n);
  const day = /^(timestamp|date)$/.test(kind) ? dateWords(e.state) : null;
  const top = stuck(e);
  const words = top ? 'Check the sensor' : numeric ? withUnit(reading(n), unit)
    : day ?? undefined;
  return (
    <Body e={e} more={{ omit: ['unit_of_measurement', 'options', 'last_reset'], noHistory: true, noChanges: numeric || !!day }}>
      <Headline e={e} words={words} sub={top ? `It says ${withUnit(reading(n), unit)}, the most it can show. Dust in the opening can do that.` : words ? null : undefined} />
      {numeric && <SensorGraph e={e} />}
    </Body>
  );
}

/** Doors, windows, motion, smoke: the word, and when it happened today. */
export function BinaryDetail({ e }: { e: HassEntity }) {
  const kind = String(e.attributes.device_class ?? '');
  const open = e.state === 'on';
  const pane = kind === 'window' || (kind === 'door' && /slid/i.test(friendly(e)));
  return (
    <Body e={e} more={{ noHistory: true }}>
      <Headline e={e} />
      {!isGone(e) && kind === 'door' && !pane && <DoorScene open={open} />}
      {!isGone(e) && kind === 'garage_door' && <span className="sd-scene is-garage" aria-hidden><i style={{ transform: `translateY(-${open ? 86 : 0}%)` }} /></span>}
      {!isGone(e) && pane && <span className="sd-scene is-glass" aria-hidden><i style={{ transform: `translateX(${open ? 46 : 0}%)` }} /></span>}
      <HistoryPane e={e} />
    </Body>
  );
}
