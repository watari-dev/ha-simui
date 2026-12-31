import type { CSSProperties } from 'react';
import {
  Activity, BatteryLow, BatteryMedium, ChevronRight, CloudFog, Droplet, Droplets, Flame, Gauge, PersonStanding, Sun, Thermometer,
  Wifi, Zap, type LucideIcon,
} from 'lucide-react';
import { useEntity } from '../../hass/context';
import type { HistoryPoint } from '../../hass/history';
import { Spark, saysSomething } from '../../components/spark';
import { Disc, Row } from '../../home/Row';
import type { Line } from '../../home/model';
import { isDead } from '../../home/status';
import type { HassEntity } from '../../types';
import { domainOf, friendly, heldFor, relativeTime } from '../../util';
import { fullness, isNumber, reading, urgency } from './words';

const ICONS: Record<string, LucideIcon> = {
  temperature: Thermometer, humidity: Droplets, moisture: Droplet, power: Zap, energy: Zap, illuminance: Sun, battery: BatteryMedium,
  carbon_dioxide: CloudFog, pm25: CloudFog, pm10: CloudFog, smoke: Flame, gas: Flame, carbon_monoxide: Flame, motion: PersonStanding,
  occupancy: PersonStanding, presence: PersonStanding, connectivity: Wifi, pressure: Gauge, atmospheric_pressure: Gauge,
};

/** How full, as a short bar. It turns red when nearly out of room. */
function Meter({ value }: { value: number }) {
  return <i className={`simui-meter${value >= 90 ? ' is-hot' : ''}`} style={{ '--p': value / 100 } as CSSProperties} aria-hidden />;
}

/** A sensor on a line of its own, among other devices. */
export function ReadingRow({ line, e, points }: { line: Line; e: HassEntity; points?: HistoryPoint[] }) {
  const { value, unit } = reading(e);
  const dc = e.attributes.device_class;
  const level = urgency(e);
  const Icon = level === 1 ? BatteryLow : ICONS[String(dc)] ?? Activity;
  const number = domainOf(e.entity_id) === 'sensor' && (isNumber(e) || dc === 'timestamp');
  const since = relativeTime(e.last_changed);
  const full = fullness(e);
  return (
    <Row
      line={line}
      className={level > 1 ? 'is-hot' : ''}
      lead={<Disc on={false} label=""><Icon size={19} /></Disc>}
      state={number ? level === 1 ? 'Battery low' : since && `Changed ${since}`
        : domainOf(e.entity_id) !== 'binary_sensor' ? `${value}${since ? `, ${since}` : ''}`
          : value === 'Fine' ? value : heldFor(value, e.last_changed)}
      control={number ? (
        <>
          {saysSomething(points, dc, e.attributes.unit_of_measurement) && <Spark points={points!} width={64} height={24} />}
          {full !== null && <Meter value={full} />}
          <span className="sh-figure">{value}<small>{unit}</small></span>
        </>
      ) : null}
    />
  );
}

/** A sensor in a list of nothing but sensors: name, value, one short line high. */
export function Reading({ id, name, points, onOpen }: {
  id: string; name: (full: string, deviceClass: unknown) => string; points?: HistoryPoint[]; onOpen: () => void;
}) {
  const e = useEntity(id);
  if (!e) return null;
  const dead = isDead(e);
  const { value, unit } = dead ? { value: 'Offline', unit: '' } : reading(e);
  const full = dead ? null : fullness(e);
  const plain = dead || domainOf(id) === 'binary_sensor';
  return (
    <button type="button" className={`sh-reading${dead ? ' is-off' : ''}${urgency(e) > 1 ? ' is-hot' : ''}`} onClick={onOpen} title={relativeTime(e.last_changed)}>
      <span>{name(friendly(e), e.attributes.device_class)}</span>
      {!dead && saysSomething(points, e.attributes.device_class, e.attributes.unit_of_measurement) && <Spark points={points!} width={56} height={22} />}
      {full !== null && <Meter value={full} />}
      <b className={plain ? 'is-word' : undefined}>{value}<small>{unit}</small></b>
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}
