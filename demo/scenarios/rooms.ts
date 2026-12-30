import type { HvacCardConfig } from '../../src/HvacCardConfig.ts';
import { sensor, switched } from './InventedHouse.ts';
import type { ScenarioEntity } from './Scenario.ts';

type Opened = [from: number, to: number][];

export interface AroundOptions {
  living: number;
  bedroom: number;
  study: number;
  /** Fine particles in the living room, by hours ago. */
  particles?: [hoursAgo: number, value: number][];
  co2?: number;
  aqi?: number;
  window?: Opened;
  bathFan?: Opened;
}

/** Three rooms with sensors, a window contact, two exhaust fans and an outdoor index. */
export function around(options: AroundOptions): { others: Record<string, ScenarioEntity>; config: Partial<HvacCardConfig> } {
  const { living, bedroom, study, particles = [[24, 4]], co2 = 690, aqi = 28, window = [], bathFan = [[8.2, 7.8]] } = options;
  return {
    others: {
      'sensor.living_room_temperature': sensor('Living room temperature', '°F', [[24, living]]),
      'sensor.bedroom_temperature': sensor('Bedroom temperature', '°F', [[24, bedroom]]),
      'sensor.study_temperature': sensor('Study temperature', '°F', [[24, study]]),
      'sensor.living_room_particles': sensor('Living room PM2.5', 'µg/m³', particles),
      'sensor.bedroom_co2': sensor('Bedroom CO₂', 'ppm', [[24, co2]]),
      'sensor.outdoor_index': sensor('Outdoor air quality index', undefined, [[24, aqi]]),
      'binary_sensor.bedroom_window': switched('Bedroom window', window, { device_class: 'window' }),
      'fan.bathroom': switched('Bathroom fan', bathFan),
      'switch.kitchen_hood': switched('Kitchen hood', [[2.4, 2]]),
    },
    config: {
      rooms: [
        { name: 'Living room', temperature: 'sensor.living_room_temperature', particles: 'sensor.living_room_particles' },
        { name: 'Bedroom', temperature: 'sensor.bedroom_temperature', co2: 'sensor.bedroom_co2' },
        { name: 'Study', temperature: 'sensor.study_temperature' },
      ],
      outdoor_air: [{ entity: 'sensor.outdoor_index', scale: 'us_aqi' }],
      openings: [{ entity: 'binary_sensor.bedroom_window', name: 'Bedroom window' }],
      exhaust_fans: [
        { entity: 'fan.bathroom', name: 'Bathroom fan' },
        { entity: 'switch.kitchen_hood', name: 'Kitchen hood' },
      ],
    },
  };
}
