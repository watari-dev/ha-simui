import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BatteryMedium, Home, Sun, UtilityPole, type LucideIcon } from 'lucide-react';
import { useAggregate } from '../hass/context';
import { isDead } from '../home/status';
import { useActions } from '../dashboard/useActions';
import { Section } from '../dashboard/RowList';
import type { Block } from '../dashboard/types';
import type { HassEntity } from '../types';
import { domainOf } from '../util';
import { kw } from './chartData';
import './EnergyFlow.css';

/** Optional sub-config carried on `block.options.energyFlow` (read structurally). */
interface EnergyFlowOptions {
  /** Marks a card block as this diagram (see BlockChrome). */
  energyFlow?: boolean;
  /** Explicit entity assignment, bypassing the heuristic classifier. */
  solar?: string;
  load?: string;
  grid?: string;
  battery?: string;
  /** Battery state-of-charge sensor (`%`). Omit ⇒ derived from the entity set. */
  batterySoc?: string;
  /**
   * Sign of an importing grid reading. `1` (default, Tesla idiom): a POSITIVE grid
   * power value means importing. `-1`: a positive value means exporting (some
   * inverters report the opposite). Flips the import/export interpretation.
   */
  gridSign?: 1 | -1;
  /**
   * Sign of a discharging battery reading. `1` (default, Tesla idiom): a POSITIVE
   * battery power value means discharging (battery → home). `-1`: a positive value
   * means charging.
   */
  batterySign?: 1 | -1;
}

function readOptions(block: Block): EnergyFlowOptions {
  const options = (block as { options?: Omit<EnergyFlowOptions, 'energyFlow'> & { energyFlow?: EnergyFlowOptions | boolean } }).options;
  const flag = options?.energyFlow;
  // The roles sit in a sub-config object, or beside a bare `energyFlow: true`.
  if (typeof flag === 'object' && flag) return flag;
  return flag && options ? { ...options, energyFlow: true } : {};
}

// Roles by entity id, for blocks saved without them.
const RX_SOC = /charge|state_of_charge|\bsoc\b|battery_level|_level$/i;
const RX_SOLAR = /sol(ar)?|pv|generation|inverter|production/i;
const RX_BATTERY = /batt|powerwall/i;
const RX_GRID = /grid|site|import|export|mains|utility|feed/i;

interface Picked { solar?: string; load?: string; grid?: string; battery?: string; soc?: string }

/** Below 50 W nothing is really flowing: inverters and meters never read exactly zero. */
const IDLE = 0.05;

/** Kilowatts, or null when the sensor is missing or says nothing. */
function power(e: HassEntity | undefined): number | null {
  if (!e || isDead(e) || e.state.trim() === '' || !Number.isFinite(Number(e.state))) return null;
  return Math.round(Number(e.state) * (e.attributes.unit_of_measurement === 'W' ? 0.1 : 100)) / 100;
}

const and = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0]);

/** The whole picture in one or two short sentences. */
function sentence(solar: number, grid: number, battery: number, dead: boolean): string {
  if (dead) return 'The energy sensors are offline.';
  const from = [solar >= IDLE && 'solar', battery >= IDLE && 'the battery', grid >= IDLE && 'the grid'].filter((x) => x !== false);
  const first = from.length ? `Running on ${and(from)}.` : 'Nothing is flowing right now.';
  const rest = battery <= -IDLE && grid <= -IDLE ? 'Charging the battery and selling the rest.'
    : battery <= -IDLE ? 'Charging the battery.' : grid <= -IDLE ? 'Selling the rest to the grid.' : '';
  return `${first} ${rest}`.trim();
}

/**
 * Where power comes from and goes to right now: solar above, the grid and the battery either
 * side, the home in the middle.
 *
 * Signs follow Tesla: grid above zero is buying, battery above zero is feeding the home.
 * `gridSign` and `batterySign` turn that around.
 */
export function EnergyFlow({ block }: { block: Block }) {
  const opts = readOptions(block);
  const ids = resolveIds(block, opts);
  const all = [ids.solar, ids.load, ids.grid, ids.battery, ids.soc].map((id) => id ?? '');
  const now = useAggregate((s) => JSON.stringify([...all.slice(0, 4).map((id) => power(s[id])), charge(s[ids.soc ?? ''])]), all);
  const [solarRaw, loadRaw, gridRaw, batteryRaw, soc] = useMemo(() => JSON.parse(now) as (number | null)[], [now]);
  const solar = Math.max(0, solarRaw ?? 0);
  const grid = (gridRaw ?? 0) * (opts.gridSign ?? 1) || 0;
  const battery = (batteryRaw ?? 0) * (opts.batterySign ?? 1) || 0;
  // With no meter for the house, it uses whatever comes in and does not go out again.
  const load = loadRaw ?? (ids.load || gridRaw === null ? null : Math.max(0, solar + grid + battery));

  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  const left = !!ids.grid;
  const right = !!(ids.battery || ids.soc);
  return (
    <Section title={block.title ?? 'Right now'}>
      <p className="simui-flow-say">{sentence(solar, grid, battery, solarRaw === null && gridRaw === null && batteryRaw === null)}</p>
      <div ref={ref} className={`simui-flow${seen ? ' is-seen' : ''}`}>
        {ids.solar && <Node at="solar" icon={Sun} name="Solar" value={solarRaw === null ? null : solar} on={solar >= IDLE} id={ids.solar} />}
        {ids.solar && <Wire at="solar" flow={solar} own />}
        {left && <Node at="grid" icon={UtilityPole} name="Grid" value={gridRaw} id={ids.grid} note={grid >= IDLE ? 'Buying' : grid <= -IDLE ? 'Selling' : 'Idle'} on={grid <= -IDLE} />}
        {left && <Wire at="grid" flow={grid} own={grid < 0} />}
        <Node at="home" icon={Home} name="Home" value={load} id={ids.load} />
        {right && <Wire at="battery" flow={battery} own />}
        {right && (
          <Node
            at="battery" icon={BatteryMedium} name={soc === null ? 'Battery' : `Battery ${Math.round(soc)}%`} value={ids.battery ? batteryRaw : null} id={ids.battery ?? ids.soc}
            note={battery >= IDLE ? 'In use' : battery <= -IDLE ? 'Charging' : 'Idle'} on={Math.abs(battery) >= IDLE}
          />
        )}
      </div>
    </Section>
  );
}

function charge(e: HassEntity | undefined): number | null {
  return e && !isDead(e) && Number.isFinite(Number(e.state)) ? Number(e.state) : null;
}

type Place = 'solar' | 'grid' | 'home' | 'battery';

function Node({ at, icon: Icon, name, value, note, on, id }: {
  at: Place; icon: LucideIcon; name: string; value: number | null; note?: string; on?: boolean; id?: string;
}) {
  const run = useActions();
  const text = value === null ? 'Offline' : `${kw(Math.abs(value))} kW`;
  const said = value === null ? undefined : note;
  return (
    <button
      type="button" className={`simui-flow-node at-${at}${on && value !== null ? ' is-on' : ''}${value === null ? ' is-off' : ''}`}
      disabled={!id} aria-label={[name, text, said].filter(Boolean).join(', ')} onClick={() => id && run({ action: 'more-info' }, id)}
    >
      <span className="simui-flow-disc"><Icon size={at === 'home' ? 26 : 22} strokeWidth={1.9} aria-hidden /></span>
      <span className="simui-flow-text">
        <b>{value === null ? text : <>{kw(Math.abs(value))}<small> kW</small></>}</b>
        <span>{name}</span>
        {said && <span>{said}</span>}
      </span>
    </button>
  );
}

/** Above zero the dots run to the home. Three speeds, so a wobbling number does not restart them. */
function Wire({ at, flow, own }: { at: Place; flow: number; own?: boolean }) {
  const size = Math.abs(flow);
  const live = size >= IDLE;
  const seconds = size < 1 ? 4.5 : size < 3 ? 3 : 2;
  return (
    <i className={`simui-flow-wire at-${at}${live ? ' is-live' : ''}${own ? ' is-own' : ''}${flow < 0 ? ' is-out' : ''}`} style={{ '--t': `${seconds}s` } as CSSProperties} aria-hidden>
      {live && <><em /><em /></>}
    </i>
  );
}

function resolveIds(block: Block, opts: EnergyFlowOptions): Picked {
  const picked: Picked = {
    solar: opts.solar,
    load: opts.load,
    grid: opts.grid,
    battery: opts.battery,
    soc: opts.batterySoc,
  };
  for (const id of block.entityIds) {
    const lower = id.toLowerCase();
    // How full the battery is, not how much it is giving.
    if (!picked.soc && domainOf(lower) === 'sensor' && RX_SOC.test(lower) && !/_now$|power|_w$|_kw$/.test(lower)) {
      picked.soc = id;
      continue;
    }
    if (!picked.solar && RX_SOLAR.test(lower)) {
      picked.solar = id;
      continue;
    }
    if (!picked.battery && RX_BATTERY.test(lower)) {
      picked.battery = id;
      continue;
    }
    if (!picked.grid && RX_GRID.test(lower)) {
      picked.grid = id;
      continue;
    }
    if (!picked.load) {
      picked.load = id;
    }
  }
  return picked;
}
