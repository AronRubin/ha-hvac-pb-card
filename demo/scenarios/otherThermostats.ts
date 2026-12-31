import type { HouseDescription, PartConfig } from '../../src/HvacCardConfig.ts';
import { sensor } from './InventedHouse.ts';
import type { Scenario, ScenarioEntity } from './Scenario.ts';

type Row = ScenarioEntity['past'][number];

/** The invented home with another maker's thermostat, which reports only what that maker's integration does. */
function withThermostat(home: Scenario, thermostat: {
  platform: string;
  maker: string;
  attributes: Record<string, unknown>;
  /** What the thermostat says about itself at a moment, from what the invented house was doing. */
  says: (action: string, effort: number) => Record<string, unknown>;
  parts: PartConfig[];
  more: Record<string, ScenarioEntity>;
  devices?: Scenario['devices'];
  house?: Partial<HouseDescription>;
}): Scenario {
  const { platform, maker, attributes, says, parts, more, devices, house } = thermostat;
  const { 'climate.downstairs': climate, 'sensor.furnace_output': output, 'sun.sun': sun, 'weather.home': weather } = home.entities;
  const lastBefore = (past: Row[], ago: number) => past.findLast(([at]) => at >= ago);
  const moments = [...new Set([...climate!.past, ...output!.past].map(([ago]) => ago))].sort((a, b) => b - a);
  const past = moments.flatMap((ago): Row[] => {
    const [, state, was = {}] = lastBefore(climate!.past, ago) ?? [];
    if (state === undefined) return [];
    const { hvac_action: action, preset_mode: _, next_activity_time: __, ...rest } = was;
    return [[ago, state, { ...rest, ...says(String(action), Number(lastBefore(output!.past, ago)?.[1] ?? 0)) }]];
  });
  const { volume, weather: from, version } = home.config.house;
  return {
    ...home,
    devices: { equipment: { name: 'Downstairs', maker, area: 'hall' }, ...devices },
    config: { house: { version: version!, weather: from!, volume: volume!, systems: [{ zones: [{ entity: 'climate.downstairs' }], parts }], ...house } },
    entities: {
      'climate.downstairs': { origin: { platform, device: 'equipment' }, attributes: { ...climate!.attributes, ...attributes }, past },
      'sun.sun': sun!,
      'weather.home': weather!,
      ...more,
    },
  };
}

/**
 * An ecobee with a two-stage furnace, a humidifier and room sensors that were never put in an area.
 * Shapes from Home Assistant 2026.12.4, `components/ecobee`.
 */
export const ecobee = (home: Scenario): Scenario => {
  const room = (name: string, device: string, temperature: number): Record<string, ScenarioEntity> => ({
    [`sensor.${device}_temperature`]: { ...sensor(`${name} Temperature`, '°F', [[24, temperature]]), origin: { platform: 'ecobee', device } },
    [`binary_sensor.${device}_occupancy`]: { origin: { platform: 'ecobee', device }, attributes: { friendly_name: `${name} Occupancy`, device_class: 'occupancy' }, past: [[24, 'off']] },
  });
  const own = { platform: 'ecobee', device: 'equipment' };
  const classed = (entity: ScenarioEntity, device_class: string): ScenarioEntity => ({ ...entity, attributes: { ...entity.attributes, device_class } });
  const more = {
    ...room('Bedroom', 'bedroom', 67),
    ...room('Nursery', 'nursery', 70),
    'humidifier.downstairs': {
      origin: own, attributes: { friendly_name: 'Downstairs', device_class: 'humidifier' },
      past: [[24, 'on', { action: 'idle' }], [7.1, 'on', { action: 'humidifying' }], [6.5, 'on', { action: 'idle' }], [3.3, 'on', { action: 'humidifying' }], [2.8, 'on', { action: 'idle' }]],
    } satisfies ScenarioEntity,
    'sensor.downstairs_temperature': { ...sensor('Downstairs Temperature', '°F', [[24, 69]]), origin: own },
    'sensor.downstairs_carbon_dioxide': classed({ ...sensor('Downstairs Carbon dioxide', 'ppm', [[24, 1480]]), origin: own }, 'carbon_dioxide'),
    'sensor.downstairs_air_quality': classed({ ...sensor('Downstairs Air quality index', undefined, [[24, 62]]), origin: own }, 'aqi'),
    'number.downstairs_fan_minimum_on_time': { origin: { ...own, key: 'fan_min_on_time' }, attributes: { friendly_name: 'Downstairs Fan minimum on time' }, past: [[24, '5']] } satisfies ScenarioEntity,
    'switch.downstairs_ventilator_20m_timer': { origin: own, attributes: { friendly_name: 'Downstairs Ventilator 20m Timer' }, past: [[24, 'off']] } satisfies ScenarioEntity,
    'weather.downstairs': { origin: own, attributes: { friendly_name: 'Downstairs', temperature_unit: '°F', supported_features: 1 }, past: [[24, 'cloudy', { temperature: 33 }]] } satisfies ScenarioEntity,
  };
  for (const id of ['sensor.bedroom_temperature', 'sensor.nursery_temperature', 'sensor.downstairs_temperature'] as const)
    (more as Record<string, ScenarioEntity>)[id] = classed((more as Record<string, ScenarioEntity>)[id]!, 'temperature');
  return withThermostat(home, {
    platform: 'ecobee', maker: 'ecobee',
    attributes: { supported_features: 415, fan_modes: ['auto', 'on'], hvac_modes: ['heat_cool', 'heat', 'cool', 'off'] },
    says: (action, effort) => {
      const running = action === 'heating' ? `auxHeat${effort > 50 ? 2 : 1},fan` : action === 'cooling' ? 'compCool1,fan' : action === 'fan' ? 'fan' : '';
      return { hvac_action: action, preset_mode: 'temp', climate_mode: 'Home', fan: running ? 'on' : 'off', equipment_running: running, fan_min_on_time: 5 };
    },
    parts: [{ type: 'burner' }, { type: 'air_conditioner' }, { type: 'fan' }, { type: 'filter' }, { type: 'humidifier', entity: 'humidifier.downstairs' }],
    devices: { bedroom: { name: 'Bedroom', maker: 'ecobee' }, nursery: { name: 'Nursery', maker: 'ecobee' } },
    house: { rooms: [{ name: 'Bedroom', temperature: ['sensor.bedroom_temperature'] }, { name: 'Nursery', temperature: ['sensor.nursery_temperature'] }] },
    more,
  });
};

/** A Carrier with a two-stage air conditioner. Its status names the stage: low in the morning, high in the heat of the day. */
export const twoStage = (home: Scenario): Scenario => {
  const past = home.entities['climate.downstairs']!.past.map(([ago, , more]): Row => {
    const hour = (((Number(home.clock.split(':')[0]) - ago) % 24) + 24) % 24;
    return [ago, more?.hvac_action === 'cooling' ? (hour > 12 && hour < 21 ? 'high' : 'low') : 'off'];
  });
  const { house } = home.config;
  const systems = house.systems.map((system) => ({
    ...system, parts: (system.parts ?? []).map((part) => (part.type === 'air_conditioner' ? { ...part, effort: 'sensor.outdoor_unit' } : part)),
  }));
  return {
    ...home,
    config: { house: { ...house, systems } },
    entities: { ...home.entities, 'sensor.outdoor_unit': { origin: { platform: 'ha_carrier', key: 'odu_status', device: 'equipment' }, attributes: { friendly_name: 'Outdoor unit status' }, past } },
  };
};

/**
 * A Honeywell on Total Connect Comfort, with a humidifier that only says it may run.
 * Shapes from Home Assistant 2026.12.4, `components/honeywell`.
 */
export const honeywell = (home: Scenario): Scenario => {
  const own = (key?: string) => ({ platform: 'honeywell', device: 'equipment', ...(key && { key }) });
  const reads = (name: string, unit: string, value: number, device_class: string, key?: string): ScenarioEntity => {
    const entity = sensor(name, unit, [[24, value]]);
    return { ...entity, origin: own(key), attributes: { ...entity.attributes, device_class } };
  };
  return withThermostat(home, {
    platform: 'honeywell', maker: 'Honeywell',
    attributes: { supported_features: 411, fan_modes: ['on', 'auto', 'diffuse'], hvac_modes: ['off', 'heat_cool', 'cool', 'heat'] },
    says: (action) => ({ hvac_action: action, preset_mode: 'hold', fan_action: action === 'idle' ? 'idle' : 'running', permanent_hold: false }),
    parts: [{ type: 'burner', speeds: 'one' }, { type: 'air_conditioner' }, { type: 'fan' }, { type: 'filter' }, { type: 'humidifier' }],
    more: {
      'humidifier.downstairs_humidifier': { origin: own('humidifier'), attributes: { friendly_name: 'Downstairs Humidifier', device_class: 'humidifier', humidity: 35 }, past: [[24, 'on']] },
      'sensor.downstairs_temperature': reads('Downstairs Temperature', '°F', 69, 'temperature'),
      'sensor.downstairs_humidity': reads('Downstairs Humidity', '%', 36, 'humidity'),
      'sensor.downstairs_outdoor_temperature': reads('Downstairs Outdoor temperature', '°F', 34, 'temperature', 'outdoor_temperature'),
      'sensor.downstairs_outdoor_humidity': reads('Downstairs Outdoor humidity', '%', 71, 'humidity', 'outdoor_humidity'),
    },
  });
};
