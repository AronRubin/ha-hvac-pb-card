import type { HouseDescription } from '../../src/HvacCardConfig.ts';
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
  /** Fine and coarse particles outdoors, from a second source. */
  outdoorParticles?: [fine: number, coarse: number];
  window?: Opened;
  bathFan?: Opened;
}

/** Three rooms with sensors, a window contact, two exhaust fans and an outdoor index. */
export function around(options: AroundOptions): { others: Record<string, ScenarioEntity>; config: Partial<HouseDescription>; areas: Record<string, string> } {
  const { living, bedroom, study, particles = [[24, 4]], co2 = 690, aqi = 28, outdoorParticles, window = [], bathFan = [[8.2, 7.8]] } = options;
  const inArea = (area: string, entity: ScenarioEntity, more: object = {}): ScenarioEntity => ({ ...entity, attributes: { ...entity.attributes, ...more }, origin: { platform: 'zha', area } });
  const garden = (name: string, kind: string, value: number): ScenarioEntity =>
    ({ ...sensor(name, 'µg/m³', [[24, value]]), attributes: { ...sensor(name, 'µg/m³', []).attributes, device_class: kind }, origin: { platform: 'waqi', area: 'garden' } });
  return {
    areas: { living: 'Living room', bedroom: 'Bedroom', study: 'Study', bath: 'Bathroom', garden: 'Garden' },
    others: {
      'sensor.living_room_temperature': inArea('living', sensor('Living room temperature', '°F', [[24, living]]), { device_class: 'temperature' }),
      'sensor.bedroom_temperature': inArea('bedroom', sensor('Bedroom temperature', '°F', [[24, bedroom]]), { device_class: 'temperature' }),
      'sensor.study_temperature': inArea('study', sensor('Study temperature', '°F', [[24, study]]), { device_class: 'temperature' }),
      'sensor.living_room_particles': inArea('living', sensor('Living room PM2.5', 'µg/m³', particles), { device_class: 'pm25' }),
      'sensor.bedroom_co2': inArea('bedroom', sensor('Bedroom CO₂', 'ppm', [[24, co2]]), { device_class: 'carbon_dioxide' }),
      'sensor.outdoor_index': { ...inArea('garden', sensor('Outdoor air quality index', undefined, [[24, aqi]]), { device_class: 'aqi' }), origin: { platform: 'airnow', area: 'garden' } },
      ...(outdoorParticles && {
        'sensor.outdoor_pm2_5': garden('Outdoor PM2.5', 'pm25', outdoorParticles[0]),
        'sensor.outdoor_pm10': garden('Outdoor PM10', 'pm10', outdoorParticles[1]),
      }),
      'binary_sensor.bedroom_window': switched('Bedroom window', window, { device_class: 'window' }),
      'fan.bathroom': inArea('bath', switched('Bathroom fan', bathFan)),
      'switch.kitchen_hood': switched('Kitchen hood', [[2.4, 2]]),
    },
    config: {
      rooms: [
        { name: 'Living room', temperature: 'sensor.living_room_temperature', particles: 'sensor.living_room_particles' },
        { name: 'Bedroom', temperature: 'sensor.bedroom_temperature', co2: 'sensor.bedroom_co2' },
        { name: 'Study', temperature: 'sensor.study_temperature' },
      ],
      outdoor_air: [
        ...(outdoorParticles ? [{ entity: 'sensor.outdoor_pm2_5', scale: 'pm25' as const }, { entity: 'sensor.outdoor_pm10' }] : []),
        { entity: 'sensor.outdoor_index', scale: 'us_aqi' },
      ],
      openings: [{ entity: 'binary_sensor.bedroom_window', name: 'Bedroom window' }],
      exhaust_fans: [
        { entity: 'fan.bathroom', name: 'Bathroom fan' },
        { entity: 'switch.kitchen_hood', name: 'Kitchen hood' },
      ],
    },
  };
}
