import { useState } from 'react';
import { useDashboard } from '../../dashboard/store';
import type { HassEntities } from '../../types';
import { domainOf, friendly } from '../../util';
import type { ActionMap, HassAction } from '../types';
import { DeviceChoice } from './DeviceList';
import { Field, Pick, Text } from './controls';
import { isGuarded, isRisky } from '../../dashboard/rows/guard';

type Choice = 'usual' | 'more-info' | 'toggle' | 'navigate' | 'scene' | 'url' | 'call-service' | 'none';

const PAGES: [string, string][] = [
  ['home', 'Home'], ['category/lights', 'Lights'], ['category/climate', 'Climate'], ['category/blinds', 'Blinds'], ['category/media', 'Media'],
  ['category/security', 'Security'], ['category/switches', 'Switches'], ['category/power', 'Energy'], ['category/sensors', 'Sensors'], ['category/scenes', 'Scenes'],
];

type Service = Extract<HassAction, { action: 'call-service' }>;
const targetOf = (a: HassAction | undefined): string | undefined => {
  const t = a?.action === 'call-service' ? (a.target as { entity_id?: string | string[] } | undefined)?.entity_id : undefined;
  return Array.isArray(t) ? t[0] : t;
};
const runsScene = (a: HassAction | undefined) =>
  a?.action === 'call-service' && /^(scene|script)\.turn_on$/.test(a.service) && !a.data && !!targetOf(a);

/** What a tap, a hold and a double tap do on one device. */
export function ActionSettings({ entityId, actions, states, onChange }: {
  entityId: string; actions: ActionMap; states: HassEntities; onChange: (next: ActionMap | undefined) => void;
}) {
  const set = (slot: keyof ActionMap, a: HassAction | undefined) => {
    const next = { ...actions, [slot]: a };
    if (!a) delete next[slot];
    onChange(Object.keys(next).length ? next : undefined);
  };
  const row = (slot: keyof ActionMap, label: string) => <Slot key={slot} label={label} entityId={entityId} value={actions[slot]} states={states} onChange={(a) => set(slot, a)} />;
  return (
    <>
      {row('tap', 'When tapped')}
      {domainOf(entityId) === 'light' && row('iconTap', 'When its dot is tapped')}
      {row('hold', 'When held')}
      {row('doubleTap', 'When tapped twice')}
    </>
  );
}

function Slot({ label, entityId, value, states, onChange }: {
  label: string; entityId: string; value: HassAction | undefined; states: HassEntities; onChange: (a: HassAction | undefined) => void;
}) {
  const guarded = isGuarded(entityId, states);
  const kind: Choice = !value ? 'usual' : runsScene(value) ? 'scene' : value.action;
  // "Scene" and "service" need one more answer before there is anything to save.
  const [asked, setAsked] = useState<Choice | null>(null);
  const shown = asked ?? kind;
  const options: { value: Choice; label: string }[] = [
    { value: 'usual', label: 'The usual' },
    { value: 'more-info', label: 'Show its details' },
    ...(guarded && kind !== 'toggle' ? [] : [{ value: 'toggle' as const, label: 'Turn it on or off' }]),
    { value: 'scene', label: 'Start a scene or script' },
    { value: 'navigate', label: 'Go to a page' },
    { value: 'url', label: 'Open a website' },
    { value: 'call-service', label: 'Run a Home Assistant action' },
    { value: 'none', label: 'Nothing' },
  ];
  const choose = (c: Choice) => {
    setAsked(null);
    if (c === 'usual') onChange(undefined);
    else if (c === 'navigate') onChange({ action: 'navigate', path: 'home' });
    else if (c === 'scene' || c === 'url' || c === 'call-service') setAsked(c);
    else onChange({ action: c });
  };
  return (
    <>
      <Field label={label}><Pick value={shown} options={options} onChange={choose} /></Field>
      {shown === 'navigate' && value?.action === 'navigate' && <PageChoice path={value.path} onChange={(path) => onChange({ action: 'navigate', path })} />}
      {shown === 'url' && <Text type="url" aria-label="Address" placeholder="https://" value={value?.action === 'url' ? value.url : ''} onChange={(url) => onChange(url ? { action: 'url', url } : undefined)} />}
      {shown === 'scene' && <SceneChoice id={targetOf(value)} states={states} onPick={(id) => { setAsked(null); onChange({ action: 'call-service', service: `${domainOf(id)}.turn_on`, target: { entity_id: id } }); }} />}
      {shown === 'call-service' && <ServiceFields entityId={entityId} value={value?.action === 'call-service' ? value : undefined} states={states} onChange={onChange} />}
    </>
  );
}

function PageChoice({ path, onChange }: { path: string; onChange: (path: string) => void }) {
  const { config } = useDashboard();
  const pages = [...PAGES, ...(config?.rooms ?? []).map((r): [string, string] => [`room/${r.id}`, r.name])];
  if (!pages.some(([p]) => p === path)) pages.push([path, path]);
  return <Pick label="Page" value={path} options={pages.map(([value, label]) => ({ value, label }))} onChange={onChange} />;
}

function SceneChoice({ id, states, onPick }: { id: string | undefined; states: HassEntities; onPick: (id: string) => void }) {
  const list = Object.values(states).filter((e) => /^(scene|script)\./.test(e.entity_id)).map((e) => ({ value: e.entity_id, label: friendly(e) }));
  if (!list.length) return <p className="simui-hint">There are no scenes or scripts in this home yet.</p>;
  return <Pick label="Scene or script" value={id ?? ''} options={[...(id ? [] : [{ value: '', label: 'Choose one' }]), ...list]} onChange={(v) => { if (v) onPick(v); }} />;
}

/** The far end of the deep end: any action, by name. */
function ServiceFields({ entityId, value, states, onChange }: { entityId: string; value: Service | undefined; states: HassEntities; onChange: (a: HassAction | undefined) => void }) {
  const [service, setService] = useState(value?.service ?? '');
  const [data, setData] = useState(value?.data ? JSON.stringify(value.data) : '');
  const [wrong, setWrong] = useState('');
  const target = targetOf(value);
  const save = (next: { service?: string; target?: string | null; data?: string }) => {
    const name = (next.service ?? service).trim();
    const to = next.target === undefined ? target : next.target ?? undefined;
    const raw = (next.data ?? data).trim();
    let extra: object | undefined;
    try { extra = raw ? (JSON.parse(raw) as object) : undefined; } catch { return setWrong('The extra settings are not finished yet.'); }
    if (extra && (typeof extra !== 'object' || Array.isArray(extra))) return setWrong('Extra settings look like {"brightness_pct": 60}.');
    if (!/^[a-z_]+\.[a-z0-9_]+$/.test(name)) return setWrong(name ? 'An action looks like light.turn_on.' : '');
    const action: HassAction = { action: 'call-service', service: name, ...(to ? { target: { entity_id: to } } : {}), ...(extra ? { data: extra } : {}) };
    if (isRisky(action, entityId, states)) return setWrong('Locks, outside doors, valves and alarms never work from a tap on a card.');
    setWrong('');
    onChange(action);
  };
  return (
    <>
      <Text aria-label="Action" placeholder="light.turn_on" value={service} onChange={(v) => { setService(v); save({ service: v }); }} />
      <DeviceChoice id={target} label="On which device" title="On which device?" empty="This one" states={states} onPick={(id) => save({ target: id })} onClear={() => save({ target: null })} />
      <Field label="Extra settings"><Text placeholder={'{"brightness_pct": 60}'} value={data} onChange={(v) => { setData(v); save({ data: v }); }} /></Field>
      {wrong && <p className="simui-hint is-wrong" role="status">{wrong}</p>}
    </>
  );
}
