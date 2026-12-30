import { Spark } from '../../components/spark';
import { iconNode } from '../../components/icons';
import { useEntity } from '../../hass/context';
import { isDead } from '../../home/status';
import { formatNumber, friendly } from '../../util';
import { GaugeTile } from '../../widgets';
import { reading } from '../rows/words';
import { Section } from '../RowList';
import type { Block } from '../types';
import { useActions } from '../useActions';

/** Saved in the block's options, so every field is optional and old ones keep working. */
interface StatOptions {
  statVariant?: 'stat' | 'gauge' | 'label' | 'divider';
  icon?: string;
  label?: string;
  /** A few fixed numbers to draw under the value. */
  spark?: number[];
  showDelta?: boolean;
  sublabel?: string;
  /** label: no line after it. */
  noRule?: boolean;
  /** divider: only room, no line. */
  spacer?: boolean;
}

/** The small things between cards: one big number, a dial, a heading, a gap. */
export function StatBlock({ block }: { block: Block }) {
  const o = (block as { options?: StatOptions }).options ?? {};
  if (o.statVariant === 'divider') return <div className={`simui-stat-divider${o.spacer ? ' is-spacer' : ''}`} role={o.spacer ? undefined : 'separator'} />;
  if (o.statVariant === 'label') {
    return (
      <h3 className="simui-stat-section">
        {o.icon && iconNode(o.icon, 17)}
        {o.label ?? block.title ?? 'Section'}
        {o.sublabel && <span>{o.sublabel}</span>}
        {!o.noRule && <i aria-hidden />}
      </h3>
    );
  }
  return o.statVariant === 'gauge' ? <Dial id={block.entityIds[0] ?? ''} name={o.label ?? block.title} /> : <BigNumber block={block} o={o} />;
}

function Dial({ id, name }: { id: string; name?: string }) {
  const entity = useEntity(id);
  return entity ? <GaugeTile entity={entity} name={name} /> : <Missing />;
}

const Missing = () => <div className="sh-card"><p className="sh-quiet">This sensor is no longer in Home Assistant.</p></div>;

function BigNumber({ block, o }: { block: Block; o: StatOptions }) {
  const id = block.entityIds[0] ?? '';
  const e = useEntity(id);
  const run = useActions();
  if (!e) return <Missing />;
  const dead = isDead(e);
  const { value, unit } = dead ? { value: 'Offline', unit: '' } : reading(e);
  const spark = o.spark && o.spark.length > 1 ? o.spark : undefined;
  const change = spark && o.showDelta !== false ? spark[spark.length - 1] - spark[0] : 0;
  const label = o.label ?? block.title ?? friendly(e);
  return (
    <Section title={block.title && o.label ? block.title : undefined} bare>
      <button type="button" className={`simui-stat${dead ? ' is-off' : ''}`} onClick={() => run({ action: 'more-info' }, id)}>
        <span>{label}</span>
        <span><b>{value}<small>{unit}</small></b>{change !== 0 && <i>{change > 0 ? '+' : '−'}{formatNumber(Math.abs(change))}</i>}</span>
        {spark && <Spark points={spark.map((v, t) => ({ t, v }))} width={120} height={30} area />}
      </button>
    </Section>
  );
}
