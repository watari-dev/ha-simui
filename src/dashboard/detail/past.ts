import { useEffect, useState } from 'react';
import { useHassSource } from '../../hass/context';

/** One change of a device: when, its state, and one attribute if it was asked for. */
export interface Past { t: number; state: string; value?: number }

interface Row { s?: string; state?: string; lu?: number; last_updated?: string | number; a?: Record<string, unknown>; attributes?: Record<string, unknown> }

export const toMs = (when: number | string | undefined): number =>
  typeof when === 'number' ? (when < 1e12 ? when * 1000 : when) : Date.parse(when ?? '');

/**
 * What a device did lately, asked once from Home Assistant's recorder. Empty when there is no
 * recorder or no connection: nothing is made up.
 */
export function usePast(entityId: string, hours: number, attr?: string, skip?: boolean): Past[] {
  const source = useHassSource();
  const [past, setPast] = useState<Past[]>([]);
  useEffect(() => {
    let live = true;
    setPast([]);
    if (skip || !source.connection) return;
    const end = Date.now();
    source.connection
      .sendMessagePromise<Record<string, Row[] | undefined>>({
        type: 'history/history_during_period',
        start_time: new Date(end - hours * 3_600_000).toISOString(),
        end_time: new Date(end).toISOString(),
        entity_ids: [entityId],
        minimal_response: !attr,
        no_attributes: !attr,
        significant_changes_only: false,
      })
      .then((res) => {
        if (!live) return;
        setPast((res?.[entityId] ?? []).flatMap((row): Past[] => {
          const t = toMs(row.lu ?? row.last_updated);
          const state = row.s ?? row.state;
          if (!Number.isFinite(t) || state == null) return [];
          const value = Number.parseFloat(String(attr ? (row.a ?? row.attributes)?.[attr] : state));
          return [{ t, state, value: Number.isFinite(value) ? value : undefined }];
        }));
      })
      .catch(() => { /* no recorder: the strip stays away */ });
    return () => { live = false; };
  }, [source, entityId, hours, attr, skip]);
  return past;
}
