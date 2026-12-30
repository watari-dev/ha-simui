import type { ComponentType } from 'react';
import type { WidgetProps } from '../types';
import { CameraTile } from './CameraTile';
import { RowTile } from './RowTile';
import { WeatherTile } from './WeatherTile';

// Most devices are one line on a card. These have something to show that a line cannot.
const OWN: Record<string, ComponentType<WidgetProps>> = { camera: CameraTile, weather: WeatherTile };

/** Only used when somebody picks it: a plain sensor reads better as a line. */
export { GaugeTile } from './GaugeTile';

export const widgetFor = (domain: string): ComponentType<WidgetProps> => OWN[domain] ?? RowTile;
