import { Chart } from '../../components/Chart';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { Section } from '../RowList';
import type { Block } from '../types';

/** History as a chart. Two or more lines also get a choice of range; `options.totals` adds up kWh. */
export function ChartBlock({ block }: { block: Block }) {
  if (!block.chart) return null;
  const totals = !!(block as { options?: { totals?: boolean } }).options?.totals;
  return (
    <Section title={block.chart.title ?? block.title}>
      <div className="simui-pad">
        <ErrorBoundary fallback={<p className="sh-quiet">This chart cannot be shown.</p>}>
          <Chart key={`${block.chart.window.value}${block.chart.window.unit}`} spec={{ ...block.chart, title: undefined }} rangeToggle={totals || block.chart.series.length > 1} totals={totals} />
        </ErrorBoundary>
      </div>
    </Section>
  );
}
