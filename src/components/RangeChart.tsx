import { Suspense, useMemo, useState } from 'react';
import { lazyPart } from '../lazyPart';
import type { ChartSpec } from '../dashboard/types';
import type { HistoryWindow } from '../hass/history';
import { Segment } from './Controls';

// The chart library is the heaviest part of a sheet: fetch it only when there is a chart.
const Chart = lazyPart(() => import('./Chart'), 'Chart');

type ChartRange = '24h' | '7d' | '30d';

const RANGES: { value: ChartRange; label: string; window: HistoryWindow }[] = [
  { value: '24h', label: 'Day', window: { value: 24, unit: 'h' } },
  { value: '7d', label: 'Week', window: { value: 7, unit: 'd' } },
  { value: '30d', label: 'Month', window: { value: 30, unit: 'd' } },
];

/** One reading over time, and a choice of how far back. */
export function RangeChart({ entityId }: { entityId: string }) {
  const [now, setNow] = useState<ChartRange>('24h');
  const win = RANGES.find((r) => r.value === now)!.window;
  const spec = useMemo(() => oneLine(entityId, win), [entityId, win]);
  return (
    <div className="sd-chart">
      <Segment label="Time shown" value={now} options={RANGES} onPick={async (v) => { setNow(v as ChartRange); return true; }} />
      <div className="sd-canvas"><Suspense fallback={null}><Chart spec={spec} /></Suspense></div>
    </div>
  );
}

function oneLine(entityId: string, window: HistoryWindow): ChartSpec {
  return {
    window,
    bucket: window.unit === 'd' ? 'day' : 'hour',
    reducer: 'mean',
    backend: 'history',
    header: { showCurrent: false, colorize: false },
    axes: [{ id: 'main', opposite: true }],
    series: [{ entity: entityId, fill: 'area', opacity: 0.12, strokeWidth: 2, color: 'var(--text)', axisId: 'main' }],
  };
}
