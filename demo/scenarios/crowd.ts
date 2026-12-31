import { sensor, switched } from './InventedHouse.ts';
import type { Scenario, ScenarioEntity } from './Scenario.ts';

type Origin = NonNullable<ScenarioEntity['origin']>;
const from = (origin: Origin, entity: ScenarioEntity, more: object = {}): ScenarioEntity => ({ ...entity, origin, attributes: { ...entity.attributes, ...more } });
const climate = (name: string, modes: string[], temperature: number): ScenarioEntity => ({
  attributes: { friendly_name: name, hvac_modes: modes, hvac_action: 'idle', temperature: 68, current_temperature: temperature },
  past: [[24, modes.at(-1)!]],
});

/** Everything that makes looking through a home hard: more thermostats, a car, a heater, doubtful sensors and backward indexes. */
export function crowd(home: Scenario): Scenario {
  const car = { platform: 'teslemetry', device: 'car' };
  const upstairs = { platform: 'ha_carrier', key: 'thermostat', device: 'equipment' };
  return {
    ...home,
    areas: { ...home.areas, office: 'Office', drive: 'Driveway' },
    devices: {
      ...home.devices,
      car: { name: 'Car', maker: 'Tesla', area: 'drive' },
      split: { name: 'Wall unit', maker: 'Daikin', area: 'office' },
      heater: { name: 'Space heater', maker: 'Dreo', area: 'study' },
      garage: { name: 'Garage door' },
      forecast: { name: 'Air forecast', maker: 'Google', area: 'garden' },
    },
    entities: {
      'climate.car': from(car, climate('Car climate', ['off', 'heat_cool'], 41)),
      'binary_sensor.car_door': from(car, switched('Car front door', [], { device_class: 'door' })),
      'climate.space_heater': { ...from({ platform: 'dreo', device: 'heater' }, climate('Space heater', ['off', 'heat'], 70)), past: [[24, 'unavailable']] },
      ...home.entities,
      'climate.upstairs': from(upstairs, climate('Upstairs', ['off', 'heat', 'cool', 'heat_cool'], 67)),
      'climate.office': from({ platform: 'daikin', device: 'split' }, climate('Office', ['off', 'heat', 'cool'], 69)),
      'sensor.furnace_voltage': from({ platform: 'ha_carrier', key: 'line_voltage', device: 'equipment', category: 'diagnostic' }, sensor('Furnace line voltage', 'V', [[24, 240]]), { device_class: 'voltage' }),
      'sensor.furnace_outdoor': from({ platform: 'ha_carrier', key: 'outdoor_temperature', device: 'equipment' }, sensor('Furnace outdoor temperature', '°F', [[24, 47]]), { device_class: 'temperature' }),
      'sensor.office_temperature': from({ platform: 'zha', area: 'office' }, sensor('Office temperature', '°F', [[24, 69]]), { device_class: 'temperature' }),
      'sensor.office_humidity': from({ platform: 'zha', area: 'office' }, sensor('Office humidity', '%', [[24, 41]]), { device_class: 'humidity' }),
      'sensor.office_fridge': from({ platform: 'zha', area: 'office' }, sensor('Office fridge temperature', '°F', [[24, 38]]), { device_class: 'temperature' }),
      'binary_sensor.garage_door': from({ platform: 'myq', device: 'garage' }, switched('Garage door', [], { device_class: 'garage_door' })),
      'sensor.universal_index': from({ platform: 'google_air_quality', key: 'uaqi', device: 'forecast' }, sensor('Universal air quality index', undefined, [[24, 74]]), { device_class: 'aqi' }),
      'sensor.local_index': from({ platform: 'google_air_quality', key: 'local_aqi', device: 'forecast' }, sensor('AQI (US) AQI', undefined, [[24, 32]]), { device_class: 'aqi' }),
      'sensor.garden_particles': from({ platform: 'google_air_quality', device: 'forecast' }, sensor('Garden PM2.5', 'µg/m³', [[24, 4]]), { device_class: 'pm25' }),
    },
  };
}
