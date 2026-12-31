import { memo, useMemo, useState, type MouseEvent } from 'react';
import { Info, Lock, Power } from 'lucide-react';
import { useCallService, useEntity } from '../hass/context';
import type { HistoryPoint } from '../hass/history';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { QuickControls, isControllable } from '../components/QuickControls';
import { HomeActionsProvider, type HomeActions } from '../home/homeContext';
import type { Line, LineKind } from '../home/model';
import { plainName, withoutRoom } from '../home/names';
import { Disc, Row } from '../home/Row';
import { LineRow } from '../home/rows';
import { isDead } from '../home/status';
import type { ActionMap } from '../editor/types';
import type { HassEntity } from '../types';
import type { HassAction } from '../widgets/tileContract';
import { domainOf, friendly } from '../util';
import { useActions } from './useActions';
import {
  NumberRow, PersonRow, RunRow, SelectRow, SwitchRow, UpdateRow, VacuumRow, VolumeRow, WaterHeaterRow, type RowProps,
} from './rows/OtherRows';
import { useGuarded } from './rows/useGuarded';
import { ReadingRow } from './rows/ReadingRow';
import { OPENINGS } from './rows/words';

export interface EntityRowProps {
  entityId: string;
  actions?: ActionMap;
  /** A name somebody typed. */
  name?: string;
  /** The heading above: its words are left out of the name. */
  heading?: string;
  /** Ask before turning something off: for servers. */
  careful?: boolean;
  /** Show a player as its volume. */
  volume?: boolean;
  points?: HistoryPoint[];
}

const SWITCHES = new Set(['switch', 'input_boolean', 'humidifier', 'automation', 'remote']);

/** The line Home would use for this, if it has one. */
function homeKind(id: string, e: HassEntity, guarded: boolean): LineKind | null {
  switch (domainOf(id)) {
    case 'light': return 'light';
    case 'climate': return 'climate';
    case 'fan': return 'fan';
    case 'lock': return 'lock';
    case 'media_player': return 'media';
    case 'camera': return 'camera';
    case 'alarm_control_panel': return 'alarm';
    case 'cover': return guarded ? 'garage' : 'cover';
    case 'valve': return 'valve';
    case 'siren': return 'switch';
    case 'binary_sensor': return OPENINGS.has(String(e.attributes.device_class)) ? 'contact' : null;
    default: return null;
  }
}

function OwnRow({ line, e, careful, guarded, points }: RowProps & { careful?: boolean; guarded: boolean; points?: HistoryPoint[] }) {
  const d = domainOf(e.entity_id);
  if (SWITCHES.has(d)) return <SwitchRow line={line} e={e} careful={careful} guarded={guarded} />;
  switch (d) {
    case 'scene':
    case 'script':
    case 'button':
    case 'input_button': return <RunRow line={line} e={e} guarded={guarded} />;
    case 'number':
    case 'input_number': return <NumberRow line={line} e={e} />;
    case 'select':
    case 'input_select': return <SelectRow line={line} e={e} />;
    case 'vacuum': return <VacuumRow line={line} e={e} />;
    case 'water_heater': return <WaterHeaterRow line={line} e={e} />;
    case 'person':
    case 'device_tracker': return <PersonRow line={line} e={e} />;
    case 'update': return <UpdateRow line={line} e={e} />;
    default: return <ReadingRow line={line} e={e} points={points} />;
  }
}

/** A scene or button nobody has used yet says "unknown", and still works. */
const neverUsed = (e: HassEntity) => e.state === 'unknown' && /^(scene|script|button|input_button)\./.test(e.entity_id);

/**
 * One device on one line, for every block and card people add. It draws Home's own line
 * where Home has one. The name opens the sheet; nothing that locks or lets people in
 * moves from one tap.
 */
export const EntityRow = memo(function EntityRow({ entityId, actions, name, heading, careful, volume, points }: EntityRowProps) {
  const e = useEntity(entityId);
  const call = useCallService();
  const run = useActions();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const full = name ?? (e ? friendly(e) : entityId);
  const label = name ? full : plainName((heading && withoutRoom(full, heading)) || full, e?.attributes.device_class);
  const guarded = useGuarded(entityId);
  const kind = e ? homeKind(entityId, e, guarded) : null;
  const line = useMemo<Line>(() => ({ key: entityId, kind: kind ?? 'switch', name: label, ids: [entityId] }), [entityId, kind, label]);

  const fire = (a: HassAction | undefined) => run(a ?? { action: 'more-info' }, entityId);
  const home = useMemo<HomeActions>(() => ({
    open: () => fire(actions?.tap),
    menu: (x, y) => { if (actions?.hold && !/^(none|more-info)$/.test(actions.hold.action)) fire(actions.hold); else setMenu({ x, y }); },
    goPower: () => {},
  }), [entityId, actions, run]); // eslint-disable-line react-hooks/exhaustive-deps

  const onIcon = actions?.iconTap && ((ev: MouseEvent) => {
    if (!(ev.target as Element).closest('.sh-disc, .sh-pic, .sh-art')) return;
    ev.stopPropagation();
    fire(actions.iconTap);
  });
  const dead = !e || (isDead(e) && !neverUsed(e));

  return (
    <HomeActionsProvider value={home}>
      <div
        className="simui-line"
        onClickCapture={onIcon}
        onDoubleClick={actions?.doubleTap && ((ev) => { if ((ev.target as Element).closest('.sh-tt')) fire(actions.doubleTap); })}
      >
        {dead ? (
          <Row line={line} className="is-off" lead={<Disc on={false} label=""><i className="sh-dash" /></Disc>} state={e ? 'Offline' : 'No longer in Home Assistant'} />
        ) : volume && domainOf(entityId) === 'media_player' ? <VolumeRow line={line} e={e} />
          : kind ? <LineRow line={line} />
            : <OwnRow line={line} e={e} careful={careful} guarded={guarded} points={points} />}
      </div>
      {menu && e && (
        <ContextMenu
          items={menuItems()}
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          header={!dead && isControllable(entityId) && !guarded ? <QuickControls entityId={entityId} compact /> : undefined}
        />
      )}
    </HomeActionsProvider>
  );

  function menuItems(): ContextMenuItem[] {
    const d = domainOf(entityId);
    const items: ContextMenuItem[] = [];
    if (!dead && !careful && !guarded && (d === 'light' || d === 'fan' || SWITCHES.has(d))) {
      items.push({ label: e!.state === 'on' ? 'Turn off' : 'Turn on', icon: <Power size={15} />, onClick: () => run({ action: 'toggle' }, entityId) });
    }
    if (!dead && d === 'lock' && e!.state === 'unlocked') {
      items.push({ label: 'Lock', icon: <Lock size={15} />, onClick: () => void call('lock', 'lock', {}, { entity_id: entityId }) });
    }
    items.push({ label: 'Details', icon: <Info size={15} />, onClick: () => run({ action: 'more-info' }, entityId) });
    return items;
  }
});
