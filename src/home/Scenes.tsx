import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, Clapperboard, House, LogOut, Moon, Sofa, Sparkles, Sunrise, Utensils, type LucideIcon } from 'lucide-react';
import { useCallService, useEntityKeys, useHassSource } from '../hass/context';
import { useRegistry } from '../dashboard/areas';
import { domainOf } from '../util';
import { pickScenes, scenesOf, type SceneKind } from './now';

const ICONS: Record<SceneKind, LucideIcon> = {
  night: Moon, leave: LogOut, home: House, movie: Clapperboard, dinner: Utensils, morning: Sunrise, relax: Sofa, other: Sparkles,
};

/** Every scene Home could offer, without the ones hidden in Home Assistant. A scene that sits in a room is that room's own. */
export function useScenes() {
  const source = useHassSource();
  const keys = useEntityKeys();
  const meta = useRegistry();
  return useMemo(() => {
    const devices = new Map(source.registry?.devices.map((d) => [d.id, d.area_id]));
    const rooms = new Set(source.registry?.entities
      .filter((e) => /^(scene|script)\./.test(e.entity_id) && (e.area_id || (e.device_id && devices.get(e.device_id))))
      .map((e) => e.entity_id));
    return scenesOf(source.getStates(), (id) => rooms.has(id)).filter((x) => !meta?.[x.id]?.hidden && !meta?.[x.id]?.disabled);
  }, [keys, source, meta]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Up to four buttons for the whole home. */
export const Scenes = memo(function Scenes({ chosen, only, most = 4, onAll }: { chosen?: string[]; most?: number; /** One kind, for the wall. */ only?: SceneKind; onAll?: () => void }) {
  const all = useScenes();
  const shown = useMemo(() => pickScenes(all, chosen).filter((x) => !only || x.kind === only).slice(0, most), [all, chosen, only, most]);
  if (!shown.length) return null;
  const buttons = shown.map((s) => <SceneButton key={s.id} id={s.id} name={s.name} kind={s.kind} />);
  if (only) return <>{buttons.slice(0, 1)}</>;
  return (
    <section className="sh-scenes" aria-label="Scenes">
      {buttons}
      {onAll && all.length > shown.length && <button type="button" className="sh-scene is-all" aria-label="All scenes" title="All scenes" onClick={onAll}><span>All scenes</span><ChevronRight size={18} aria-hidden /></button>}
    </section>
  );
});

function SceneButton({ id, name, kind }: { id: string; name: string; kind: SceneKind }) {
  const call = useCallService();
  const [said, setSaid] = useState<'' | 'busy' | 'done' | 'failed'>('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (said !== 'done' && said !== 'failed') return;
    const t = window.setTimeout(() => setSaid(''), 2200);
    return () => window.clearTimeout(t);
  }, [said]);
  const run = () => {
    setSaid('busy');
    void Promise.resolve(call(domainOf(id), 'turn_on', {}, { entity_id: id })).then(() => 'done' as const, () => 'failed' as const).then((s) => { if (alive.current) setSaid(s); });
  };
  const Icon = said === 'done' ? Check : ICONS[kind];
  return (
    <button type="button" className={`sh-scene${said === 'done' ? ' is-done' : ''}`} disabled={said === 'busy'} onClick={run}>
      <Icon size={18} strokeWidth={1.9} aria-hidden /><span>{name}</span>
      <span className="simui-sr-only" role="status">{said === 'done' ? 'Done' : said === 'failed' ? 'That did not work' : ''}</span>
      {said === 'failed' && <small>Did not work</small>}
    </button>
  );
}
