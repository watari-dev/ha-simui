import type { HassEntity } from '../../types';
import { DayStrip } from '../../graphs/DayStrip';
import { SensorGraph } from '../../graphs/SensorGraph';
import '../../graphs/graphs.css';

/** The last 24 hours. A number the device measures is a line; anything else is a strip, filled while it was on, open or home. */
export function HistoryPane({ e, now, unit = '', title }: { e: HassEntity; now?: number | null; unit?: string; title?: string }) {
  if (now == null) return <DayStrip e={e} />;
  return (
    <section className="sd-part">
      <h3>{title}</h3>
      <SensorGraph e={e} now={now} unit={unit} />
    </section>
  );
}
