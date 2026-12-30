// Which device pages this home has something for, so the tabs never open an empty page.
import type { HassEntities } from '../../types';
import { isHere } from './index';
import { domainOf, friendly } from '../../util';

/** Every device page, in the order the tabs show them. */
const CATEGORIES = ['lights', 'climate', 'media', 'security', 'sensors', 'power', 'scenes', 'server'];

/** The category pages this home has something for. */
export function presentCategories(states: HassEntities): string[] {
  const live = new Set<string>(); // kinds of device Home Assistant still runs
  const has = { opening: false, reading: false, power: false, server: false };
  for (const id in states) {
    const e = states[id];
    const d = domainOf(id);
    const dc = e.attributes.device_class;
    if (isHere(e)) {
      live.add(d);
      if (d === 'sensor' && e.attributes.unit_of_measurement != null) has.reading = true;
    }
    if (d === 'binary_sensor' && (dc === 'door' || dc === 'window' || dc === 'motion')) has.opening = true;
    if (d === 'sensor' && (dc === 'power' || dc === 'energy')) has.power = true;
    if (!has.server && SERVER.test(`${id} ${friendly(e)}`)) has.server = true;
  }
  const any = (...d: string[]) => d.some((x) => live.has(x));
  const present: Record<string, boolean> = {
    lights: any('light'), climate: any('climate', 'humidifier'), media: any('media_player'),
    security: any('lock', 'alarm_control_panel') || has.opening, sensors: has.reading || any('binary_sensor'),
    power: has.power, scenes: any('scene', 'script'), server: has.server,
  };
  return CATEGORIES.filter((id) => present[id]);
}
const SERVER = /docker|proxmox|container|zfs|truenas|\bnas\b|\bpbs\b|server/i;
