import type { HassEntity } from '../../types';
import { RangeChart } from '../../components/RangeChart';
import { useHassSource } from '../../hass/context';
import { friendly } from '../../util';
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
  const words = numeric ? withUnit(reading(n), unit)
    : day ?? undefined;
  return (
    <Body e={e} more={{ omit: ['unit_of_measurement', 'options', 'last_reset'], noHistory: true, noChanges: numeric || !!day }}>
      <Headline e={e} words={words} sub={words ? null : undefined} />
      {numeric && <RangeChart entityId={e.entity_id} />}
    </Body>
  );
}

/** Doors, windows, motion, smoke: the word, and when it happened today. */
export function BinaryDetail({ e }: { e: HassEntity }) {
  const live = !!useHassSource().connection;
  const kind = String(e.attributes.device_class ?? '');
  const open = e.state === 'on';
  const pane = kind === 'window' || (kind === 'door' && /slid/i.test(friendly(e)));
  return (
    <Body e={e} more={{ noHistory: true }}>
      <Headline e={e} />
      {!isGone(e) && kind === 'door' && !pane && <DoorScene open={open} />}
      {!isGone(e) && kind === 'garage_door' && <span className="sd-scene is-garage" aria-hidden><i style={{ transform: `translateY(-${open ? 86 : 0}%)` }} /></span>}
      {!isGone(e) && pane && <span className="sd-scene is-glass" aria-hidden><i style={{ transform: `translateX(${open ? 46 : 0}%)` }} /></span>}
      {live && <HistoryPane e={e} />}
    </Body>
  );
}
