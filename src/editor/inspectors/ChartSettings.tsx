import { useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import type { HassEntities } from '../../types';
import { friendly } from '../../util';
import { EntityPicker } from '../EntityPicker';
import type { BlockConfig, ChartSeries, ChartSpec } from '../types';
import { Dots, Field, Group, Num, Segments, Switch, Text } from './controls';

const BLANK: ChartSpec = { window: { value: 24, unit: 'h' }, header: { showCurrent: true, colorize: true }, axes: [{ id: 'left' }], series: [] };
const RANGES = [{ value: '24h', label: 'Day' }, { value: '7d', label: 'Week' }, { value: '30d', label: 'Month' }];
const RIGHT = 'right';

interface Props { block: BlockConfig; states: HassEntities; onChange: (patch: Partial<BlockConfig>) => void }

/** The card's own list of devices follows its lines, so both always agree. */
const put = (onChange: Props['onChange'], chart: ChartSpec) => onChange({ chart, entityIds: [...new Set(chart.series.map((s) => s.entity))] });

/** How far back, and which readings. */
export function ChartSettings({ block, states, onChange }: Props) {
  const chart = block.chart ?? BLANK;
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<ChartSpec>) => put(onChange, { ...chart, ...patch });
  const setLine = (id: string, patch: Partial<ChartSeries>) => set({ series: chart.series.map((s) => (s.entity === id ? { ...s, ...patch } : s)) });
  const nameOf = (s: ChartSeries) => s.name || (states[s.entity] ? friendly(states[s.entity]) : s.entity);
  return (
    <>
      <Group label="How far back">
        <Segments
          options={RANGES}
          value={`${chart.window.value}${chart.window.unit}`}
          // Longer than a day reads Home Assistant's daily and hourly summaries, which it keeps for good.
          onChange={(v) => set({ window: { value: parseInt(v, 10), unit: v.endsWith('h') ? 'h' : 'd' } })}
        />
      </Group>
      <div className="simui-field">
        <span>Lines on this chart</span>
        <div className="simui-devs">
          {chart.series.map((s) => (
            <div key={s.entity} className="simui-chartline">
              <div className="simui-dev">
                <button type="button" className="simui-dev-name is-first" title={s.entity} aria-expanded={open === s.entity} onClick={() => setOpen(open === s.entity ? null : s.entity)}>
                  {s.color && <i className="simui-dot" style={{ background: s.color }} aria-hidden />}
                  <span><b>{nameOf(s)}</b></span><ChevronDown size={16} aria-hidden />
                </button>
                <button type="button" className="simui-ebtn" aria-label={`Take ${nameOf(s)} off the chart`} onClick={() => set({ series: chart.series.filter((x) => x.entity !== s.entity) })}><X size={16} /></button>
              </div>
              {open === s.entity && (
                <div className="simui-linemore">
                  <Field label="Name"><Text value={s.name ?? ''} placeholder={states[s.entity] ? friendly(states[s.entity]) : s.entity} onChange={(v) => setLine(s.entity, { name: v || undefined })} /></Field>
                  <Group label="Colour"><Dots value={s.color} onChange={(color) => setLine(s.entity, { color })} /></Group>
                  <Group label="Look"><Segments options={[{ value: 'line', label: 'Line' }, { value: 'area', label: 'Filled' }]} value={s.fill} onChange={(fill) => setLine(s.entity, { fill: fill as ChartSeries['fill'] })} /></Group>
                </div>
              )}
            </div>
          ))}
        </div>
        <button type="button" className="simui-epill" onClick={() => setPicking(true)}><Plus size={16} aria-hidden />Add a reading</button>
      </div>
      {picking && (
        <EntityPicker
          title="Add a reading" one numbers have={chart.series.map((s) => s.entity)}
          onPick={([entity]) => set({ series: [...chart.series, { entity, fill: 'line', axisId: chart.axes[0]?.id ?? 'left' }] })}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}

/** Scales and a warning level: useful, but rarely the first thing anyone wants. */
export function ChartExtras({ block, states, onChange }: Props) {
  const chart = block.chart ?? BLANK;
  const set = (patch: Partial<ChartSpec>) => put(onChange, { ...chart, ...patch });
  const main = chart.series[0]?.axisId ?? chart.axes[0]?.id ?? 'left';
  const other = main === RIGHT ? 'own' : RIGHT;
  const right = chart.series.filter((s) => s.axisId && s.axisId !== main).map((s) => s.entity);
  const toRight = (id: string, on: boolean) => {
    const series = chart.series.map((s) => (s.entity === id ? { ...s, axisId: on ? other : main } : s));
    // Only the scales a line still uses.
    const all = [...chart.axes, ...[main, other].filter((a) => !chart.axes.some((x) => x.id === a)).map((a) => ({ id: a }))];
    set({ series, axes: all.filter((a) => a.id === main || series.some((s) => s.axisId === a.id)) });
  };
  return (
    <>
      <Switch checked={chart.header.showCurrent} onChange={(showCurrent) => set({ header: { ...chart.header, showCurrent } })}>Show the latest value</Switch>
      {chart.series.length > 1 && chart.series.slice(1).map((s) => (
        <Switch key={s.entity} checked={right.includes(s.entity)} onChange={(on) => toRight(s.entity, on)}>
          {`Own scale for ${s.name || (states[s.entity] ? friendly(states[s.entity]) : s.entity)}`}
        </Switch>
      ))}
      <Group label="Draw a line at">
        <Num label="Level" placeholder="No line" value={chart.thresholds?.[0]?.value} onChange={(n) => set({ thresholds: n == null ? undefined : [{ value: n, color: 'var(--warn)' }, ...(chart.thresholds?.slice(1) ?? [])] })} />
      </Group>
    </>
  );
}
