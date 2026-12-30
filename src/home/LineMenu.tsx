import { useMemo } from 'react';
import { Eye, EyeOff, Info, Pause, Power } from 'lucide-react';
import { useCallService, useHassSource } from '../hass/context';
import type { HassEntity } from '../types';
import { isGuarded } from '../dashboard/rows/guard';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { domainOf, supportsFeature } from '../util';
import type { HomeRoom, Line } from './model';
import { isDead } from './status';

export interface MenuAt { x: number; y: number; line: Line; room: HomeRoom | null }

/** The one thing you would most likely want. Never one that opens a way into the house. */
function mainAction(line: Line, es: HassEntity[]): { label: string; domain: string; service: string } | null {
  if (!es.length) return null;
  const on = es.some((e) => e.state === 'on');
  const domain = domainOf(es[0].entity_id);
  switch (line.kind) {
    case 'light': case 'switch': case 'fan':
      return { label: on ? 'Turn off' : 'Turn on', domain, service: on ? 'turn_off' : 'turn_on' };
    case 'cover': {
      const shut = es.every((e) => e.state === 'closed');
      return { label: shut ? 'Open' : 'Close', domain, service: shut ? 'open_cover' : 'close_cover' };
    }
    case 'garage':
      return es[0].state === 'open' ? { label: 'Close', domain, service: 'close_cover' } : null;
    case 'lock':
      return es[0].state === 'unlocked' && !es[0].attributes.code_format ? { label: 'Lock', domain, service: 'lock' } : null;
    case 'media': {
      const e = es.find((x) => x.state === 'playing');
      return e && supportsFeature(e, 1) ? { label: 'Pause', domain, service: 'media_pause' } : null;
    }
    default: return null;
  }
}

/** Right-click, or press and hold, on a device. */
export function LineMenu({ at, onClose, onDetails, onHide }: {
  at: MenuAt; onClose: () => void; onDetails: (l: Line) => void;
  /** Hide from Home, or bring back. */
  onHide?: (hidden: boolean) => void;
}) {
  const source = useHassSource();
  const call = useCallService();
  const { line, room } = at;
  // What the menu offers is settled when it opens. It must not change under the finger.
  const main = useMemo(() => {
    const states = source.getStates();
    if (['light', 'switch', 'fan', 'cover'].includes(line.kind) && line.ids.some((id) => isGuarded(id, states))) return null;
    return mainAction(line, line.ids.map((id) => states[id]).filter((e) => !isDead(e)));
  }, [line, source]);
  const hidden = !!room?.hiddenLines.includes(line.key);
  const items: ContextMenuItem[] = [
    ...(main ? [{
      label: main.label,
      icon: main.label === 'Pause' ? <Pause size={15} /> : <Power size={15} />,
      onClick: () => void Promise.resolve(call(main.domain, main.service, undefined, { entity_id: line.ids })).catch(() => {}),
    }] : []),
    { label: 'Details', icon: <Info size={15} />, onClick: () => onDetails(line) },
    ...(onHide ? [{
      label: hidden ? 'Show on Home' : 'Hide from Home',
      icon: hidden ? <Eye size={15} /> : <EyeOff size={15} />,
      onClick: () => onHide(!hidden),
    }] : []),
  ];
  return <ContextMenu x={at.x} y={at.y} title={line.name} items={items} onClose={onClose} />;
}
