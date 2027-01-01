// The System page, for anybody with a server at home. It looks at names, because Proxmox,
// Docker, TrueNAS and the rest share no device class. Every device lands in one group only.
import type { HassEntity } from '../../types';
import { capital } from '../../home/names';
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
const ENDS = /(server|nas|node|host|pve|proxmox)(\s+(status|online|state))?$/i;

/** "Load power" on a house battery is the house, not a computer working hard. */
const ENERGY = new Set(['W', 'kW', 'Wh', 'kWh', 'MWh']);
/** "Disk used percentage" says more than "Disk free", "Disk used" and "Disk total" in gigabytes. */
const AMOUNT = /\b(cpu|processor|memory|mem|ram|swap|disk)\b/i;
/** Settings and side facts of a guest: whether it runs is what people ask. */
const ASIDE = /\b(guest agent|locked|on ?boot|template|protected|backup running|shared|enabled)\b/;
const CAMERA = /\b(camera|doorbell|is dark|detected|siren)\b/;
const SPEED = /\b(wan|internet|speedtest|throughput|download|upload|latency|ping)\b/;
const INK = /\b(printer|ink|toner|cartridge)\b/; // "volume"
const MAC = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i;
/** "Node attic1" and "Attic1 Proxmox" are one machine, told about by two integrations or twice by one. */
const sameMachine = (who: string): string => who.toLowerCase().replace(/\b(node|host|proxmox|pve|system|server)\b/g, ' ').replace(/[^a-z0-9]+/g, '') || who.toLowerCase();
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
    // What is wrong with one goes to "Needs a look", and its settings stay in Home Assistant.
    take((x) => x.d === 'binary_sensor' && rx.test(x.words) && x.e.attributes.device_class !== 'problem' && ASIDE.test(x.words));
    const named = new Set(switches.map((id) => id.slice(7)));
    const others = take((x) => x.d === 'binary_sensor' && rx.test(x.words) && x.e.attributes.device_class !== 'problem' && !/\bproblem\b/.test(x.words));
    return [...switches, ...others.filter((id) => ![...named].some((n) => id.slice(14).startsWith(n)))];
  };
  const vms = running(GUEST);
  const containers = running(CONTAINER);
  const backups = take((x) => x.d !== 'switch' && BACKUP.test(x.words) && !NOT_BACKUP.test(x.words) && !/\bdatasets?\b/.test(x.words)
    && !(x.e.attributes.unit_of_measurement === '%' && STORAGE.test(x.words)) && !/ node$/.test(x.words));

  // A machine is a name that comes before at least two of its own vitals.
  const machines = new Map<string, { who: string; xs: Seen[] }>();
  for (const x of all) {
    if (taken.has(x.id) || x.d === 'switch' || CONTAINER.test(x.words) || GUEST.test(x.words)) continue;
    if (/\bload\b/i.test(x.name) && ENERGY.has(String(x.e.attributes.unit_of_measurement))) continue;
    const at = x.name.search(VITAL);
    const who = at > 0 ? x.name.slice(0, at).trim() : '';
    if (!who) continue;
    const key = sameMachine(who);
    const m = machines.get(key) ?? { who, xs: [] };
    m.xs.push(x);
    if (who.length > m.who.length) m.who = who;
    machines.set(key, m);
  }
  const nodes = [...machines.values()].map(({ who, xs }) => [who, xs] as const).filter(([who, xs]) => {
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
    return d === 'sensor' && !/\battachment\b/.test(words) && !INK.test(words) && STORAGE.test(words) && (SIZES.has(unit) || (unit === '%' && !e.attributes.device_class));
  });
  // How full, before how big; then the pools, and the folders in them after that. An empty folder is no news.
  const depth = (id: string) => (states[id].attributes.unit_of_measurement === '%' ? 0 : 1 + (friendly(states[id]).match(/\//g) ?? []).length);
  const shelves = storage.filter((id) => depth(id) < 2 || Number(states[id].state) >= 1).sort((a, b) => depth(a) - depth(b));
  const services = take((x) => x.d === 'binary_sensor' && (SERVICE.test(x.words) || /\b(services|apps)\b/.test(x.words)) && x.e.attributes.device_class !== 'problem')
    .sort((a, b) => Number(states[b].state === 'on') - Number(states[a].state === 'on'));
  const hosts = take((x) => x.d === 'binary_sensor' && MACHINE.test(x.name) && !STORAGE.test(x.words)
    && (/^(connectivity|running)$/.test(String(x.e.attributes.device_class)) || (!x.e.attributes.device_class && ENDS.test(x.name))));
  if (!nodes.length && !vms.length && !containers.length && !storage.length && !hosts.length && !services.length) return { blocks: [] };
  const network = take((x) => x.d !== 'switch' && NETWORK.test(x.words) && !CAMERA.test(x.words) && !MAC.test(x.e.state) && isLive(x.e) && !PEOPLE.test(String(x.e.attributes.device_class)));

  const blocks: Block[] = [];
  const add = (key: string, title: string, ids: string[], options: GroupOptions = {}, short?: (name: string) => string) => {
    const tiles = short && Object.fromEntries(ids.map((id) => [id, { name: short(friendly(states[id])) }]));
    if (ids.length) blocks.push({ ...(tiles && { tiles }), id: blockId(`server-${key}`), type: 'group', title, entityIds: ids, span: 1, options: { limit: 6, ...options } } as Block);
  };
  const watch = (key: string, title: string, ids: string[], when: AttentionOptions['when']) => {
    if (ids.length) blocks.push({ id: blockId(`server-${key}`), type: 'attention', title, entityIds: ids, span: 'full', options: { when } } as Block);
  };
  // Only what says by itself that something is wrong. A service or a guest that is off may be off on purpose.
  const problems = all.filter((x) => x.e.attributes.device_class === 'problem' && (taken.has(x.id) || [GUEST, CONTAINER, SERVICE, BACKUP, STORAGE].some((rx) => rx.test(x.words)) || MACHINE.test(x.name))).map((x) => x.id);
  const status = nodes.flatMap(([, xs]) => xs.filter((x) => x.d === 'binary_sensor' && /^(running|connectivity)$/.test(String(x.e.attributes.device_class)) && !ASIDE.test(x.words)).map((x) => x.id));
  watch('down', 'Needs a look', [...new Set([...hosts, ...status, ...problems])], 'down');
  watch('updates', 'Updates', updates, 'on');
  const rank = (x: Seen) => (x.d === 'binary_sensor' ? (/\bstatus\b/i.test(x.name) ? 0 : 6) : /\b(cpu|processor)\b/i.test(x.name) ? 1 : CORE.test(x.name) ? 2 : /disk/i.test(x.name) ? 3 : 4);
  for (const [who, xs] of nodes) add(`node-${who}`, who, vitals(xs).sort((a, b) => rank(a) - rank(b)).map((x) => x.id), { limit: 5 }, (n) => capital(plain(n.slice(n.search(VITAL) >= 0 ? n.search(VITAL) : n.startsWith(`${who} `) ? who.length + 1 : 0))));
  add('hosts', 'Hosts', hosts);
  add('vms', 'Virtual machines', vms, { careful: true, count: 'running' });
  add('containers', 'Containers', containers, { careful: true, count: 'running' });
  add('services', 'Services', services, { count: 'running' });
  add('storage', 'Storage', shelves, {}, (n) => capital(plain(n.replace(/^storage\s+/i, ''))));
  const late = (id: string) => (/last.success|next.sched/.test(id) && !/size/.test(id) ? 0 : /attempted|manager|size|_stage/.test(id) ? 2 : 1);
  add('backups', 'Backups', backups.filter((id) => states[id].attributes.device_class !== 'problem').sort((a, b) => late(a) - late(b)), { limit: 4 });
  add('network', 'Network', [...network].sort((a, b) => Number(SPEED.test(b.replace(/_/g, ' '))) - Number(SPEED.test(a.replace(/_/g, ' ')))), { limit: 4 });
  return { blocks };
}

/** "Memory used percentage" is memory: the number and its bar say the rest. */
const plain = (n: string): string => n.replace(/\s+(utili[sz]ation|usage|used)?(\s*percentage)?$/i, '').replace(/\s+(disk|storage)$/i, '').trim() || n;

/** One line for each thing: once, and a share in place of gigabytes where there is one. */
function vitals(xs: readonly Seen[]): Seen[] {
  const of = (x: Seen) => AMOUNT.exec(x.name)?.[0].toLowerCase();
  const share = new Map<string, Seen>();
  for (const x of xs) {
    const what = of(x);
    if (what && x.e.attributes.unit_of_measurement === '%' && !/\bfree\b/i.test(x.name) && !share.has(what)) share.set(what, x);
  }
  const said = new Set<string>();
  return xs.filter((x) => {
    if (ASIDE.test(x.words) || (/\bload average\b/i.test(x.name) && share.has('cpu'))) return false;
    const what = of(x);
    if (what && x.e.attributes.device_class !== 'temperature' && share.has(what)) return share.get(what) === x;
    if (x.e.attributes.device_class === 'temperature' && Number(x.e.state) === 0) return false; // it has no thermometer
    const key = /\b(status|uptime|last boot)\b/i.exec(x.name)?.[0].toLowerCase() ?? x.name;
    if (said.has(key)) return false;
    said.add(key);
    return true;
  });
}
