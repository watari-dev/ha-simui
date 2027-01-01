// The System page, for anybody with a server at home. It looks at names, because Proxmox,
// Docker, TrueNAS and the rest share no device class. Every device lands in one group only.
import type { HassEntity } from '../../types';
import { byText, domainOf, friendly } from '../../util';
import type { GroupOptions } from '../blocks/GroupBlock';
import type { AttentionOptions } from '../Attention';
import type { Block } from '../types';
import type { PresetContext, Surface } from './index';
import { blockId, isLive } from './index';

const CONTAINER = /\b(docker|containers?|portainer)\b/;
const GUEST = /\b(vm|vms|lxc|qemu|virtual machine)\b/; // not "guest": that is a bedroom
const STORAGE = /\b(zfs|truenas|zpool|pool|datasets?|datastore|volume|raid|array|storage)\b/;
const BACKUP = /\b(backups?|pbs|snapshots?)\b/;
const NOT_BACKUP = /\b(powerwall|reserve|battery|power|gateway)\b/; // "backup reserve" is a home battery
const NETWORK = /\b(unifi|udm|wan|poe|router|internet|speedtest|throughput)\b/;
const SERVICE = /\b(immich|paperless|seafile|ocis|opencloud|plex|jellyfin|emby|sonarr|radarr|sabnzbd|transmission|jdownloader|nginx|traefik|npm|roon|cockpit|grafana|vaultwarden|nextcloud|adguard|pi ?hole|frigate|service)\b/;
const SIZES = new Set(['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']);
/** What a machine says about itself. The words before it are the machine's name. */
const VITAL = /\b(cpu|processor|load|memory|mem|ram|swap|disk|uptime|temperature|temp|status|power|fan)\b/i;
const CORE = /\b(cpu|processor|memory|mem|ram|load)\b/i;
const MACHINE = /(server|nas|node|host|pve|proxmox)\b/i;

/** "Load power" on a house battery is the house, not a computer working hard. */
const ENERGY = new Set(['W', 'kW', 'Wh', 'kWh', 'MWh']);
const PEOPLE = /^(motion|occupancy|presence|door|window|opening|garage_door|sound)$/;

interface Seen { id: string; e: HassEntity; d: string; words: string; name: string }

export function buildServer({ states, registry }: PresetContext): Surface {
  const all: Seen[] = [];
  const updates: string[] = [];
  for (const id in states) {
    const meta = registry?.[id];
    if (meta?.hidden || meta?.disabled) continue;
    const e = states[id];
    const d = domainOf(id);
    if (d === 'update' || (d === 'binary_sensor' && e.attributes.device_class === 'update')) { updates.push(id); continue; }
    if (d !== 'sensor' && d !== 'binary_sensor' && d !== 'switch') continue;
    const name = friendly(e);
    all.push({ id, e, d, name, words: `${id} ${name}`.toLowerCase().replace(/[._-]+/g, ' ') });
  }
  all.sort((a, b) => byText(a.name, b.name));

  const taken = new Set<string>();
  const take = (want: (x: Seen) => boolean) => {
    const ids = all.filter((x) => !taken.has(x.id) && want(x)).map((x) => x.id);
    ids.forEach((id) => taken.add(id));
    return ids;
  };
  /** The switch where there is one: it both says and sets whether the thing runs. */
  const running = (rx: RegExp) => {
    const switches = take((x) => x.d === 'switch' && rx.test(x.words) && !/\b(restart|update|auto)\b/.test(x.words));
    const named = new Set(switches.map((id) => id.slice(7)));
    const others = take((x) => x.d === 'binary_sensor' && rx.test(x.words) && !/\bproblem\b/.test(x.words));
    return [...switches, ...others.filter((id) => ![...named].some((n) => id.slice(14).startsWith(n)))];
  };
  const vms = running(GUEST);
  const containers = running(CONTAINER);
  const backups = take((x) => x.d !== 'switch' && BACKUP.test(x.words) && !NOT_BACKUP.test(x.words));

  // A machine is a name that comes before at least two of its own vitals.
  const machines = new Map<string, Seen[]>();
  for (const x of all) {
    if (taken.has(x.id) || x.d === 'switch' || CONTAINER.test(x.words) || GUEST.test(x.words)) continue;
    if (/\bload\b/i.test(x.name) && ENERGY.has(String(x.e.attributes.unit_of_measurement))) continue;
    const at = x.name.search(VITAL);
    const who = at > 0 ? x.name.slice(0, at).trim() : '';
    if (who) machines.set(who, [...(machines.get(who) ?? []), x]);
  }
  const nodes = [...machines].filter(([who, xs]) => {
    const core = xs.filter((x) => CORE.test(x.name)).length;
    return core > 1 || (core === 1 && MACHINE.test(who));
  });
  for (const [who, xs] of nodes) {
    xs.push(...all.filter((x) => x.d === 'binary_sensor' && !taken.has(x.id) && !xs.includes(x) && x.name.startsWith(`${who} `)));
    xs.forEach((x) => taken.add(x.id));
  }

  // "Pool" may be the one people swim in: only sizes and how full something is count.
  const storage = take(({ d, e, words }) => {
    const unit = String(e.attributes.unit_of_measurement ?? '');
    return d === 'sensor' && STORAGE.test(words) && (SIZES.has(unit) || (unit === '%' && !e.attributes.device_class));
  });
  const services = take((x) => x.d === 'binary_sensor' && SERVICE.test(x.words));
  const hosts = take((x) => x.d === 'binary_sensor' && MACHINE.test(x.name) && ['connectivity', 'running', 'undefined'].includes(String(x.e.attributes.device_class)));
  if (!nodes.length && !vms.length && !containers.length && !storage.length && !hosts.length && !services.length) return { blocks: [] };
  const network = take((x) => x.d !== 'switch' && NETWORK.test(x.words) && isLive(x.e) && !PEOPLE.test(String(x.e.attributes.device_class)));

  const blocks: Block[] = [];
  const add = (key: string, title: string, ids: string[], options: GroupOptions = {}) => {
    if (ids.length) blocks.push({ id: blockId(`server-${key}`), type: 'group', title, entityIds: ids, span: 1, options: { limit: 6, ...options } } as Block);
  };
  const watch = (key: string, title: string, ids: string[], when: AttentionOptions['when']) => {
    if (ids.length) blocks.push({ id: blockId(`server-${key}`), type: 'attention', title, entityIds: ids, span: 'full', options: { when } } as Block);
  };
  const problems = backups.filter((id) => states[id].attributes.device_class === 'problem');
  const status = nodes.flatMap(([, xs]) => xs.filter((x) => x.d === 'binary_sensor').map((x) => x.id));
  watch('down', 'Down', [...hosts, ...status, ...services, ...problems, ...vms, ...containers], 'down');
  watch('updates', 'Updates', updates, 'on');
  const rank = (x: Seen) => (x.d === 'binary_sensor' ? 0 : /\b(cpu|processor)\b/i.test(x.name) ? 1 : CORE.test(x.name) ? 2 : /disk/i.test(x.name) ? 3 : 4);
  for (const [who, xs] of nodes) add(`node-${who}`, who, [...xs].sort((a, b) => rank(a) - rank(b)).map((x) => x.id), { limit: 8 });
  add('hosts', 'Hosts', hosts);
  add('vms', 'Virtual machines', vms, { careful: true, count: 'running' });
  add('containers', 'Containers', containers, { careful: true, count: 'running' });
  add('storage', 'Storage', storage);
  add('backups', 'Backups', backups);
  add('services', 'Services', services);
  add('network', 'Network', network);
  return { blocks };
}
