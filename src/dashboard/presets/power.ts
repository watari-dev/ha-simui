// The Energy page, in the order people ask: what is happening now, what is using it, and
// how the day went. No solar: the big number stands in for the picture. No single-circuit
// meters: the list goes. Switching things is on the Switches page.
import type { Block } from '../types';
import type { HassEntity } from '../../types';
import type { PresetContext, Surface } from './index';
import { blockId, isHere, isPrimary, isSum } from './index';
import { domainOf, friendly } from '../../util';

const POWER_UNITS = new Set(['W', 'kW']);
const ENERGY_UNITS = new Set(['Wh', 'kWh', 'MWh']);

function isPowerLike(e: HassEntity): boolean {
  if (domainOf(e.entity_id) !== 'sensor' || !isHere(e)) return false;
  const dc = e.attributes.device_class as string | undefined;
  const unit = e.attributes.unit_of_measurement as string | undefined;
  return dc === 'power' || dc === 'energy' || (!!unit && (POWER_UNITS.has(unit) || ENERGY_UNITS.has(unit)));
}

const inWatts = (e: HassEntity) =>
  domainOf(e.entity_id) === 'sensor' && POWER_UNITS.has(String(e.attributes.unit_of_measurement ?? ''));

/** A word on its own: "home_power" is the home, "homepod_power" is a speaker. */
const word = (w: string) => new RegExp(`(^|[._ ])(${w})([._ ]|$)`, 'i');
const SUN = 'solar|pv|photovoltaic';
/** Where power comes from, and sums: never a thing that uses it. */
const NOT_A_USER = word(`${SUN}|production|generation|inverter|grid|mains|utility|battery|powerwall|import|export|total|whole_home|site|other|untracked|unmeasured|unmetered|remaining`);
const METERED = word('gpo|plug|outlet|socket|switch|circuit|lights?|switches');

export interface EnergyRoles { load?: HassEntity; solar?: HassEntity; grid?: HassEntity; battery?: HassEntity; soc?: HassEntity }

/** Which sensors are the house, the sun, the grid and the battery. Shared with Home's energy line. */
export function energyRoles(entities: HassEntity[]): EnergyRoles {
  const watts = entities.filter((e) => inWatts(e) && isHere(e) && !METERED.test(e.entity_id));
  const pick = (own: string, not: string) =>
    watts.filter((e) => word(own).test(e.entity_id) && !word(not).test(e.entity_id.replace(word(own), '.')))
      // "load_now" and "solar_power" say it outright; prefer them to longer names.
      .sort((x, y) => Number(!word('now|power').test(x.entity_id)) - Number(!word('now|power').test(y.entity_id)) || x.entity_id.length - y.entity_id.length)[0];
  const parts = `${SUN}|production|generation|grid|battery|site|import|export|forecast|estimate|peak|average`;
  const notSun = 'load|grid|battery|site|import|export|forecast|estimate|peak|average';
  return {
    load: pick('load', parts) ?? pick('home|house|total|whole_home', parts) ?? pick('consumption', parts),
    solar: pick(SUN, notSun) ?? pick('production|generation', notSun),
    grid: pick('grid|site|mains|utility', `${SUN}|load|battery|import|export|average`),
    battery: pick('battery|powerwall', `${SUN}|load|grid|site|import|export|average`),
    soc: entities.find((e) => domainOf(e.entity_id) === 'sensor' && isHere(e) && e.attributes.unit_of_measurement === '%'
      && /powerwall|(home|house|solar)_battery|^sensor\.battery_(charge|level|soc|state)/i.test(e.entity_id) && !/reserve/i.test(e.entity_id)),
  };
}

/** What uses power, the hungriest first: no source, no sum, no forecast. */
export function powerUsers(sensors: HassEntity[], roles: EnergyRoles): HassEntity[] {
  const taken = new Set([roles.load, roles.solar, roles.battery, roles.grid].map((e) => e?.entity_id));
  const watts = (e: HassEntity) => Math.abs(Number(e.state) || 0) * (e.attributes.unit_of_measurement === 'kW' ? 1000 : 1);
  // Totals in kWh only ever go up, so they say nothing at a glance.
  return sensors
    .filter((e) => inWatts(e) && !taken.has(e.entity_id) && !NOT_A_USER.test(`${e.entity_id} ${friendly(e)}`) && !/forecast|peak|average|estimate|max|limit|rated|capacity/i.test(`${e.entity_id} ${friendly(e)}`))
    .filter((e, _, all) => !isSum(e) || all.every(isSum)) // a sum of circuits would count them twice
    .sort((a, b) => watts(b) - watts(a));
}

export function buildPower(ctx: PresetContext): Surface {
  const { states, registry } = ctx;
  const primary = (e: HassEntity) => isPrimary(e.entity_id, e, registry);
  const powerSensors = Object.values(states).filter((e) => isPowerLike(e) && primary(e));

  const surface: Surface = { blocks: [] };
  if (!powerSensors.length) return surface;

  const roles = energyRoles(powerSensors.concat(Object.values(states).filter((e) => e.attributes.device_class === 'battery' && primary(e))));
  const circuits = powerUsers(powerSensors, roles);
  const { solar, load, grid, battery, soc } = roles;
  const flow = [solar, load, grid, battery, soc].filter((e) => !!e).map((e) => e.entity_id);
  if (solar && (battery || grid || soc)) {
    surface.blocks.push({
      id: blockId('power-flow-object'), type: 'card', title: 'Right now', entityIds: flow, span: 2,
      options: {
        energyFlow: true, solar: solar.entity_id, load: load?.entity_id, grid: grid?.entity_id, battery: battery?.entity_id, batterySoc: soc?.entity_id,
      },
    } as Block);
  } else if (load ?? grid) {
    surface.blocks.push({ id: blockId('power-now'), type: 'card', entityIds: [(load ?? grid)!.entity_id], span: 1, title: 'Right now', options: { statVariant: 'stat', label: 'Your home is using' } } as Block);
    if (solar) surface.blocks.push({ id: blockId('power-solar'), type: 'card', entityIds: [solar.entity_id], span: 1, title: 'Solar', options: { statVariant: 'stat', label: 'Your panels are making' } } as Block);
  }

  if (circuits.length) {
    surface.blocks.push({
      id: blockId('power-circuits'), type: 'group', title: 'Using the most now', entityIds: circuits.map((e) => e.entity_id), span: 1,
      options: { limit: 6, sort: 'value' },
    } as Block);
  }

  // The day so far, then the week. A home without its own meter still has the grid's.
  const parts = { solar: solar?.entity_id, load: load?.entity_id, grid: grid?.entity_id, battery: battery?.entity_id };
  const meters = [solar, load, grid, battery].flatMap((e) => (e ? [e.entity_id] : []));
  if (solar || load || grid) {
    surface.blocks.push({ id: blockId('energy-graph'), type: 'card', title: solar ? 'Made and used' : 'Used', entityIds: meters, span: 'full', options: { graph: 'energy', ...parts } } as Block);
  }
  if (solar && (load || grid)) {
    surface.blocks.push({ id: blockId('energy-sources'), type: 'card', title: 'Where today’s power came from', entityIds: meters, span: 1, options: { graph: 'sources', ...parts } } as Block);
  }
  if (circuits.length > 1) {
    surface.blocks.push({ id: blockId('energy-used'), type: 'card', title: 'Using the most today', entityIds: circuits.map((e) => e.entity_id), span: 1, options: { graph: 'used', ...parts } } as Block);
  }
  return surface;
}
