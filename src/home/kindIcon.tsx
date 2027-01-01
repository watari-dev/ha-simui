import {
  Activity, Bot, Blinds, Camera, DoorOpen, Droplet, Droplets, Fan, House, LayoutGrid, Lightbulb, Lock, Plug, Power, Shield, Speaker, Thermometer, Warehouse,
  WashingMachine, Zap, type LucideIcon,
} from 'lucide-react';
import type { LineKind } from './model';

const ICONS: Record<LineKind, LucideIcon> = {
  light: Lightbulb, climate: Thermometer, air: Droplets, lock: Lock, contact: DoorOpen, cover: Blinds, garage: Warehouse, fan: Fan, robot: Bot,
  valve: Droplet, switch: Plug, media: Speaker, camera: Camera, alarm: Shield, energy: Zap, appliance: WashingMachine,
};

/** What a result in the find box is. */
export function KindIcon({ kind, size = 17 }: { kind: LineKind | 'room' | 'page' | 'reading' | 'do'; size?: number }) {
  const Icon = kind === 'room' ? House : kind === 'page' ? LayoutGrid : kind === 'reading' ? Activity : kind === 'do' ? Power : ICONS[kind];
  return <Icon size={size} strokeWidth={1.9} aria-hidden />;
}
