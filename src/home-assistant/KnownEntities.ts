import type { OutdoorAirConfig, Speeds } from '../HvacCardConfig.ts';
import type { EntityEntry } from './types.ts';

/** What an integration's entity is to the card. */
export type Place =
  | { part: 'burner' | 'electric_heater' | 'air_conditioner'; as?: 'effort'; speeds?: Speeds }
  | { part: 'fan'; as: 'airflow' }
  | { part: 'filter' | 'uv_lamp' | 'electrostatic_cell'; as: 'remaining' }
  | { part: 'humidifier'; as?: 'entity' | 'remaining' }
  /** Names the stage of a source, on or off included. Used where the home has that source and nothing says more. */
  | { stageOf: readonly ('burner' | 'air_conditioner')[] }
  | { fault: string }
  /** Exists only where the thermostat runs a heat pump. */
  | { heatPump: true }
  /** A setting whose choices name what can heat, such as "electric heat only". */
  | { heatersIn: 'options' };

interface Integration {
  /** Whether this table has been tried on real equipment. The others come from reading the integration's source. */
  tested: boolean;
  /**
   * By `translation_key`, the integration's own name for the entity. The owner can't change it.
   * An entity without one goes by its domain.
   */
  places: Record<string, Place | undefined>;
  /** The thermostat offers fan settings only where there is a fan. Others offer them everywhere. */
  fanModesMeanFan?: boolean;
  /** Every other device of the integration is a sensor in a room. */
  roomSensors?: boolean;
  /** Its outdoor temperature comes from the weather service or a sensor of its own, not from the outdoor unit. */
  outdoorsFromAfar?: boolean;
}

/**
 * Entities whose meaning is certain, because their integration says so. A new integration needs only an entry here.
 * Take the names from its source, never from an entity id.
 */
export const EQUIPMENT: Record<string, Integration | undefined> = {
  // github.com/dahlb/ha_carrier, 3.7.5. `idu_var` and `odu_var` exist only for equipment that varies its speed.
  // Any other unit says "low", "high", "Stage 2" or "on" in its status.
  ha_carrier: {
    tested: true,
    places: {
      burner: { part: 'burner' },
      idu_var: { part: 'burner', as: 'effort', speeds: 'many' },
      odu_var: { part: 'air_conditioner', as: 'effort', speeds: 'many' },
      idu_status: { stageOf: ['burner'] },
      odu_status: { stageOf: ['air_conditioner'] },
      electric_heat_stage: { part: 'electric_heater', as: 'effort' },
      heat_source: { heatersIn: 'options' },
      airflow: { part: 'fan', as: 'airflow' },
      filter_remaining: { part: 'filter', as: 'remaining' },
      humidifier_running: { part: 'humidifier', as: 'entity' },
      humidifier_remaining: { part: 'humidifier', as: 'remaining' },
      uv_lamp_remaining: { part: 'uv_lamp', as: 'remaining' },
      indoor_unit_lockout: { fault: 'Indoor unit locked out' },
      outdoor_unit_lockout: { fault: 'Outdoor unit locked out' },
    },
  },
  // Home Assistant's own. What runs is in the thermostat's `equipment_running` attribute, see ThermostatAttributes.ts.
  // Its fan settings are there even with a boiler.
  ecobee: {
    tested: false,
    roomSensors: true,
    places: {
      humidifier: { part: 'humidifier', as: 'entity' },
      aux_heat_only: { heatPump: true },
      compressor_protection_min_temp: { heatPump: true },
    },
  },
  // Home Assistant's own, for Honeywell Total Connect Comfort in North America. Its humidifier says whether it may run,
  // never whether it does, so it is no sensor for that.
  honeywell: {
    tested: false,
    fanModesMeanFan: true,
    outdoorsFromAfar: true,
    places: { humidifier: { part: 'humidifier' }, emergency_heat: { heatPump: true } },
  },
  // Home Assistant's own, for Honeywell Home and Resideo thermostats such as the T5, T6, T9 and T10.
  lyric: {
    tested: false,
    fanModesMeanFan: true,
    outdoorsFromAfar: true,
    places: { emergency_heat: { heatPump: true } },
  },
  // Home Assistant's own, for Trane and American Standard. The speed exists only for a variable compressor.
  nexia: {
    tested: false,
    places: { current_compressor_speed: { part: 'air_conditioner', as: 'effort', speeds: 'many' }, emergency_heat: { heatPump: true } },
  },
  // Home Assistant's own. One sensor names the stage for heating and cooling.
  venstar: { tested: false, places: { active_stage: { stageOf: ['burner', 'air_conditioner'] } } },
};

/** Integrations that put a car's climate control in the same list as thermostats. */
export const VEHICLES: ReadonlySet<string> = new Set([
  'bmw_connected_drive', 'fordpass', 'kia_uvo', 'mbapi2020', 'mercedesme', 'nissan_leaf', 'renault', 'subaru', 'tesla_custom',
  'tesla_fleet', 'teslemetry', 'tessie', 'toyota', 'volkswagencarnet', 'volvo',
]);

/** Integrations that report on the air outdoors, so their sensors never belong to a room. */
export const OUTDOOR_AIR: ReadonlySet<string> = new Set(['airnow', 'airvisual', 'google_air_quality', 'openweathermap', 'waqi']);

/** Pollutants the card shows outdoors by name, without a verdict. The index already counts them. */
export const POLLUTANTS: readonly string[] = ['pm10', 'pm1', 'ozone', 'nitrogen_dioxide', 'nitrogen_monoxide', 'sulphur_dioxide', 'carbon_monoxide'];

/** Sensors that repeat what another one on the same device says, by their integration's own name. */
export const ECHOES: ReadonlySet<string> = new Set(['room_average_temperature']);

/** The scale of an outdoor index, when its integration leaves no doubt. One integration can offer two that run in opposite directions. */
export function scaleOf(entry: EntityEntry | undefined, name: string): OutdoorAirConfig['scale'] {
  const { platform, translation_key: key } = entry ?? {};
  // Google names the country of its local index only in the entity's name. Its universal index is best at 100.
  if (platform === 'google_air_quality') return key === 'local_aqi' && /\bUS\b/.test(name) ? 'us_aqi' : undefined;
  // AirNow is run by the agency whose scale it is.
  return platform === 'airnow' ? 'us_aqi' : undefined;
}
