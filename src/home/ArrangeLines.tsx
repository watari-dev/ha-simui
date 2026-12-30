import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Blinds, Camera, DoorClosed, Droplet, Eye, EyeOff, Fan, GripVertical, Lightbulb, Lock, Pencil, Plug, Speaker, Thermometer, Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { useReorder, type Reorder } from '../editor/drag/useReorder';
import { arrayMove } from '../util';
import { arranged, type ArrangedRoom } from './arranged';
import type { HomeRoom, Line, LineKind } from './model';
import { NameField } from './NameField';
import type { Arrange } from './useArrange';

const GLYPH: Partial<Record<LineKind, LucideIcon>> = {
  light: Lightbulb, climate: Thermometer, lock: Lock, contact: DoorClosed, cover: Blinds, garage: Warehouse, fan: Fan,
  valve: Droplet, switch: Plug, media: Speaker, camera: Camera,
};

/** The room's own name and lines as the owner arranged them. */
export const useArranged = (room: HomeRoom, saved: ArrangedRoom | undefined): HomeRoom =>
  useMemo(() => arranged(saved ?? {}, room), [room, saved]);

/** Is anything about this room not as it came? */
export const isArranged = (r: ArrangedRoom | undefined) =>
  !!r && !!(r.label || r.lineOrder?.length || r.hiddenLines?.length || Object.keys(r.lineNames ?? {}).length);

/** One room's lines: order them, rename them, hide them. */
export function ArrangeLines({ room, arrange, everything }: {
  room: HomeRoom;
  arrange: Arrange;
  /** The room's own page also lists what never shows on Home, such as the plug of a fridge. */
  everything?: boolean;
}) {
  const lines = room.lines.filter((l) => everything || !l.quiet);
  const nameOf = (key: string) => lines.find((l) => l.key === key)?.name ?? '';
  const drag = useReorder({
    mode: 'list',
    nameOf,
    onMove: (from, to) => {
      // The full list, so a line that is not shown here keeps its place.
      const keys = room.lines.map((l) => l.key);
      arrange.patch(room.id, { lineOrder: arrayMove(keys, keys.indexOf(lines[from].key), keys.indexOf(lines[to].key)) });
    },
  });
  const now = useRef({ room, arrange });
  now.current = { room, arrange };
  const onHide = useCallback((key: string) => {
    const { room: r, arrange: a } = now.current;
    a.patch(r.id, { hiddenLines: r.hiddenLines.includes(key) ? r.hiddenLines.filter((k) => k !== key) : [...r.hiddenLines, key] });
  }, []);
  const onName = useCallback((key: string, name: string | undefined) => {
    const { room: r, arrange: a } = now.current;
    const names = { ...a.roomOf(r.id)?.lineNames };
    if (name) names[key] = name; else delete names[key];
    a.patch(r.id, { lineNames: Object.keys(names).length ? names : undefined });
  }, []);

  return (
    <>
      <div ref={drag.box} className="sh-arrlist" role="list" aria-label={`Devices in ${room.name}`}>
        {lines.map((l) => (
          <ArrangeLine key={l.key} line={l} off={room.hiddenLines.includes(l.key)} grip={drag.grip} onHide={onHide} onName={onName} />
        ))}
      </div>
      {drag.said}
    </>
  );
}

const ArrangeLine = memo(function ArrangeLine({ line, off, grip, onHide, onName }: {
  line: Line; off: boolean; grip: Reorder['grip']; onHide: (key: string) => void; onName: (key: string, name: string | undefined) => void;
}) {
  const [naming, setNaming] = useState(false);
  const pencil = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !naming) pencil.current?.focus({ preventScroll: true });
    was.current = naming;
  }, [naming]);
  const Glyph = GLYPH[line.kind] ?? Plug;
  return (
    <div data-move={line.key} role="listitem" className={`sh-arrline${off ? ' is-hidden' : ''}`}>
      <button type="button" className="sh-arrgrip" aria-label={`Move ${line.name}`} title="Drag, or use the arrow keys" {...grip}><GripVertical size={18} /></button>
      {naming ? (
        <NameField value={line.name} label={`Name for ${line.name}`} autoFocus onSave={(n) => onName(line.key, n)} onClose={() => setNaming(false)} />
      ) : (
        <>
          <Glyph className="sh-arrglyph" size={18} aria-hidden />
          <b>{line.name}</b>
          <button ref={pencil} type="button" className="sh-arrbtn" aria-label={`Rename ${line.name}`} onClick={() => setNaming(true)}><Pencil size={15} /></button>
        </>
      )}
      <button type="button" className="sh-arrbtn is-eye" aria-label={off ? `Show ${line.name}` : `Hide ${line.name}`} aria-pressed={off} onClick={() => onHide(line.key)}>
        {off ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
});
