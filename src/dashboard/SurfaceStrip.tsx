import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { iconNode } from '../components/icons';
import { tokenVar } from '../components/Tile';
import { useAggregate, useEntity, useEntityKeys, useHassSource } from '../hass/context';
import { isDead } from '../home/status';
import type { ColorToken } from '../widgets/tileContract';
import { friendly, prettyState } from '../util';
import { useRegistry } from './areas';
import { reading } from './rows/words';
import { candidatesOf, countable, resolveSource, type StripPill } from './presets/index';
import { useActions } from './useActions';

/** Pills above a customised page: how many are on, and one thing to do about it. */
export function SurfaceStrip({ pills }: { pills: StripPill[] }) {
  return pills.length ? <div className="simui-pills">{pills.map((p, i) => <PillView key={i} pill={p} />)}</div> : null;
}

/** A button when it does something, plain text when it only says something. */
function Pill({ icon, accent, onTap, children }: { icon?: ReactNode; accent?: ColorToken; onTap?: () => void; children: ReactNode }) {
  const style = accent && ({ '--pill-accent': tokenVar(accent) } as CSSProperties);
  const inside = <>{icon && <i>{icon}</i>}{children}</>;
  return onTap
    ? <button type="button" className="simui-pill" style={style} onClick={onTap}>{inside}</button>
    : <span className="simui-pill" style={style}>{inside}</span>;
}

function PillView({ pill }: { pill: StripPill }) {
  const run = useActions();
  switch (pill.kind) {
    case 'count': return <Count pill={pill} />;
    case 'nav': return <Pill icon={iconNode(pill.icon)} onTap={() => run({ action: 'navigate', path: pill.path })}>{pill.label}</Pill>;
    case 'action': return <Pill icon={iconNode(pill.icon)} onTap={() => run(pill.action)}>{pill.label}</Pill>;
    case 'conditional': return <When pill={pill} />;
    case 'status':
    case 'select': return <Value id={pill.entityId} name={pill.kind === 'select' ? pill.name : undefined} pick={pill.kind === 'select'} />;
  }
}

function Value({ id, name, pick }: { id: string; name?: string; pick: boolean }) {
  const run = useActions();
  const e = useEntity(id);
  if (!e) return null;
  const { value, unit } = isDead(e) ? { value: 'Offline', unit: '' } : reading(e);
  return <Pill onTap={() => run({ action: 'more-info' }, id)}>{name ?? friendly(e)} <b>{value}{unit}</b>{pick && <ChevronDown size={14} aria-hidden />}</Pill>;
}

function Count({ pill }: { pill: Extract<StripPill, { kind: 'count' }> }) {
  const source = useHassSource();
  const keys = useEntityKeys();
  const registry = useRegistry();
  const run = useActions();
  // Everything it could count, worked out when devices are added. Live, only these are read.
  const candidates = useMemo(() => candidatesOf(pill.source, source.getStates(), undefined, registry), [keys, pill.source, registry]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = useAggregate((s) => countable(resolveSource(pill.source, s, undefined, registry, candidates), s).length, candidates);
  return (
    <Pill icon={iconNode(pill.icon)} accent={count ? pill.accent : undefined} onTap={pill.path ? () => run({ action: 'navigate', path: pill.path! }) : undefined}>
      {count ? <><b>{count}</b> {pill.label}</> : pill.zeroText ?? <>None {pill.label}</>}
    </Pill>
  );
}

function When({ pill }: { pill: Extract<StripPill, { kind: 'conditional' }> }) {
  const { entity, state, above, below } = pill.visibleWhen;
  const visible = useAggregate((s) => {
    const e = s[entity];
    if (!e || (state != null && !(Array.isArray(state) ? state : [state]).includes(e.state))) return false;
    return !(above != null && !(Number(e.state) > above)) && !(below != null && !(Number(e.state) < below));
  }, [entity]);
  return visible ? <Pill icon={iconNode(pill.icon)} accent={pill.accent}>{prettyState(pill.label)}</Pill> : null;
}
