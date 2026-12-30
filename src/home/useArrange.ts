import { useMemo, useRef, useState } from 'react';
import { OTHER_ROOM, useDashboard } from '../dashboard/store';
import { OTHER } from './model';
import type { HomeCameras } from '../dashboard/types';
import type { ArrangedRoom } from './arranged';

export interface Arrange {
  roomOf: (id: string) => ArrangedRoom | undefined;
  patch: (id: string, patch: Partial<ArrangedRoom>) => void;
  /** Put room `id` where room `overId` is. */
  move: (id: string, overId: string) => void;
  cameras: HomeCameras;
  setCameras: (where: HomeCameras) => void;
  undo: () => void;
  canUndo: boolean;
}

/** Changes to rooms are saved at once, so each one leaves its opposite behind for Undo. */
export function useArrange(): Arrange {
  const { config, patchRoom, moveRoom, setHomeCameras } = useDashboard();
  const [undos, setUndos] = useState<(() => void)[]>([]);
  const now = useRef({ config, patchRoom, moveRoom, setHomeCameras, undos });
  now.current = { config, patchRoom, moveRoom, setHomeCameras, undos };

  return useMemo<Arrange>(() => {
    const roomOf = (id: string) => now.current.config?.rooms.find((r) => r.id === id) as ArrangedRoom | undefined;
    const keep = (undo: () => void) => setUndos((u) => [...u.slice(-49), undo]);
    return {
      roomOf,
      patch: (id, patch) => {
        const room = roomOf(id) ?? (id === OTHER ? OTHER_ROOM : undefined);
        if (!room) return;
        const before = Object.fromEntries(Object.keys(patch).map((k) => [k, room[k as keyof ArrangedRoom]]));
        now.current.patchRoom(id, patch);
        keep(() => now.current.patchRoom(id, before));
      },
      move: (id, overId) => {
        const order = now.current.config?.rooms.map((r) => r.id) ?? [];
        const from = order.indexOf(id);
        const to = order.indexOf(overId);
        if (from < 0 || to < 0 || from === to) return;
        // After the move, the neighbour that took this room's old place marks the way back.
        const back = order[from < to ? from + 1 : from - 1];
        now.current.moveRoom(id, overId);
        keep(() => now.current.moveRoom(id, back));
      },
      cameras: config?.homeCameras ?? 'row',
      setCameras: (where) => {
        const before = now.current.config?.homeCameras ?? 'row';
        if (where === before) return;
        now.current.setHomeCameras(where);
        keep(() => now.current.setHomeCameras(before));
      },
      undo: () => {
        const u = now.current.undos;
        u[u.length - 1]?.();
        setUndos(u.slice(0, -1));
      },
      canUndo: undos.length > 0,
    };
  }, [undos, config]);
}
