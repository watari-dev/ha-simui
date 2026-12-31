import type { HassEntities } from '../../types';
import { domainOf } from '../../util';
import type { BlockConfig, BlockSpan, GroupAxis, LeafTile } from '../types';
import { ChartExtras, ChartSettings } from './ChartSettings';
import { ConditionSettings } from './ConditionSettings';
import { DeviceChoice, DeviceList } from './DeviceList';
import { Field, Group, Icons, Pick, Segments, Switch, Text } from './controls';

export interface CardProps {
  block: BlockConfig;
  states: HassEntities;
  onChange: (patch: Partial<BlockConfig>) => void;
}
export interface MemberProps {
  onAdd: (ids: string[]) => void;
  onRemoveEntity: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onOpen: (id: string) => void;
}

const SIZES: { value: string; label: string; span: BlockSpan }[] = [
  { value: 's', label: 'Small', span: 1 }, { value: 'm', label: 'Medium', span: 2 }, { value: 'l', label: 'Full width', span: 'full' },
];
const sizeOf = (s: BlockSpan) => (s === 1 ? 's' : s === 2 ? 'm' : 'l');

const LOOKS: { value: LeafTile | 'rows'; label: string }[] = [{ value: 'rows', label: 'Lines' }, { value: 'slider', label: 'Volume' }, { value: 'statusboard', label: 'Open ones first' }];

const ENERGY = [
  { key: 'solar', label: 'Solar', clear: false }, { key: 'load', label: 'Your home', clear: true }, { key: 'grid', label: 'Grid', clear: true },
  { key: 'battery', label: 'Battery', clear: true }, { key: 'batterySoc', label: 'How full the battery is', clear: true },
] as const;

/** The first level: name, size, and what is on the card. */
export function CardSettings({ block, states, onChange, ...members }: CardProps & MemberProps) {
  const variant = block.options?.statVariant;
  const setOption = (patch: NonNullable<BlockConfig['options']>) => onChange({ options: { ...block.options, ...patch } });
  const graph = block.options?.graph;
  const energy = !!block.options?.energyFlow || graph === 'energy' || graph === 'sources';
  const many = block.type === 'group' || block.type === 'list' || block.type === 'attention' || (!!graph && !energy);
  const one = !many && !energy && block.type !== 'chart' && variant !== 'label' && variant !== 'divider';
  const id = block.entityIds[0];

  return (
    <>
      {(block.type === 'group' || block.type === 'list' || energy || graph) && <Field label="Name"><Text value={block.title ?? ''} placeholder="No name" onChange={(v) => onChange({ title: v || undefined })} /></Field>}
      {block.type === 'chart' && <Field label="Name"><Text value={block.chart?.title ?? ''} placeholder="No name" onChange={(v) => { if (block.chart) onChange({ chart: { ...block.chart, title: v || undefined } }); }} /></Field>}
      {(variant === 'label' || variant === 'stat' || variant === 'gauge') && <Field label="Name"><Text value={block.options?.label ?? block.title ?? ''} placeholder={variant === 'label' ? 'Heading' : 'The device’s own name'} onChange={(v) => setOption({ label: v || undefined })} /></Field>}
      {one && !variant && id && <Field label="Name"><Text value={block.tiles?.[id]?.name ?? ''} placeholder={block.title ?? String(states[id]?.attributes.friendly_name ?? id)} onChange={(v) => rename(block, id, v, onChange)} /></Field>}

      <Group label="Size"><Segments options={SIZES} value={sizeOf(block.span)} onChange={(v) => onChange({ span: SIZES.find((s) => s.value === v)!.span })} /></Group>

      {variant === 'label' && <Field label="Small text beside it"><Text value={block.options?.sublabel ?? ''} placeholder="None" onChange={(v) => setOption({ sublabel: v || undefined })} /></Field>}
      {(variant === 'label' || variant === 'stat') && <Group label="Icon"><Icons value={block.options?.icon} none={variant === 'stat' ? 'Automatic' : 'None'} onChange={(icon) => setOption({ icon })} /></Group>}
      {variant === 'label' && <Switch checked={!block.options?.noRule} onChange={(on) => setOption({ noRule: on ? undefined : true })}>Line after the heading</Switch>}
      {variant === 'divider' && <Switch checked={!block.options?.spacer} onChange={(on) => setOption({ spacer: on ? undefined : true })}>Show the line</Switch>}

      {one && (
        <DeviceChoice
          id={id} label="Device" title="Choose a device" empty="Choose one" states={states} numbers={!!variant}
          onPick={(x) => onChange({ entityIds: [x], ...(variant ? {} : { tiles: undefined }) })}
        />
      )}
      {energy && ENERGY.filter((r) => !graph || r.key !== 'batterySoc').map(({ key, label, clear }) => {
        const now = block.options?.[key];
        const put = (x: string | undefined) => {
          const options = { ...block.options, [key]: x };
          onChange({ options, entityIds: ENERGY.flatMap((r) => options[r.key] ?? []) });
        };
        return <DeviceChoice key={key} id={now} label={label} title={`Choose a reading: ${label.toLowerCase()}`} empty="None" states={states} numbers onPick={put} onClear={clear ? () => put(undefined) : undefined} />;
      })}
      {block.type === 'chart' && <ChartSettings block={block} states={states} onChange={onChange} />}
      {many && (block.source ? <p className="simui-hint">This card fills itself with whatever is on.</p> : <DeviceList block={block} states={states} {...members} />)}
    </>
  );
}

function rename(block: BlockConfig, id: string, name: string, onChange: CardProps['onChange']) {
  const { name: _old, ...rest } = block.tiles?.[id] ?? {};
  const tile = name ? { ...rest, name } : rest;
  onChange({ tiles: Object.keys(tile).length ? { ...block.tiles, [id]: tile } : undefined });
}

/** The deep end, behind "More options". */
export function CardExtras({ block, states, onChange }: CardProps) {
  const all = block.entityIds.map(domainOf);
  const scenes = all.length > 0 && all.every((d) => d === 'scene' || d === 'script');
  const readings = all.length > 0 && all.every((d) => d === 'sensor');
  // Only speakers look different as sliders: every other line has its slider already.
  const speakers = all.length > 0 && all.every((d) => d === 'media_player');
  const look = block.tile === 'slider' && !speakers ? 'rows' : block.tile ?? 'rows';
  const ways: { value: GroupAxis; label: string }[] = [
    { value: 'none', label: 'No' }, { value: 'room', label: 'By room' }, { value: 'floor', label: 'By floor' }, { value: 'device-class', label: 'By kind' },
  ];
  return (
    <>
      {block.type === 'group' && !scenes && block.axis !== 'metrics' && (
        <>
          <Group label="Show devices as">
            <Segments options={LOOKS.filter((l) => l.value !== 'slider' || speakers)} value={look} onChange={(v) => onChange({ tile: v === 'rows' ? undefined : v })} />
          </Group>
          {look === 'rows' && <Field label="Sort them under headings"><Pick value={ways.some((w) => w.value === block.axis) ? block.axis! : 'none'} options={ways} onChange={(axis) => onChange({ axis })} /></Field>}
        </>
      )}
      {block.type === 'group' && readings && <Switch checked={block.axis === 'metrics'} onChange={(on) => onChange({ axis: on ? 'metrics' : 'none', tile: undefined })}>Draw a small chart for each</Switch>}
      {block.type === 'list' && block.source && <Switch checked={block.source.hideWhenEmpty ?? true} onChange={(hideWhenEmpty) => onChange({ source: { ...block.source!, hideWhenEmpty } })}>Hide the card when nothing is on</Switch>}
      {block.type === 'chart' && <ChartExtras block={block} states={states} onChange={onChange} />}
      <ConditionSettings condition={block.visibleWhen} states={states} onChange={(visibleWhen) => onChange({ visibleWhen })} />
    </>
  );
}
