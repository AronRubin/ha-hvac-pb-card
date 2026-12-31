import type { OutdoorAirConfig, Speeds } from '../HvacCardConfig.ts';
import type { EntityEntry } from './types.ts';

/** What an integration's entity is to the card. */
export type Place =
  | { part: 'burner' | 'air_conditioner'; as?: 'effort'; speeds?: Speeds }
  | { part: 'fan'; as: 'airflow' }
  | { part: 'filter' | 'uv_lamp' | 'electrostatic_cell'; as: 'remaining' }
  | { part: 'humidifier'; as: 'entity' | 'remaining' }
  | { fault: string };

interface Integration {
  /** Whether this table has been tried on real equipment. The others come from reading the integration's source. */
  tested: boolean;
  /** By `translation_key`, the integration's own name for the entity. The owner can't change it. */
  places: Record<string, Place | undefined>;
}

/**
 * Entities whose meaning is certain, because their integration says so. A new integration needs only an entry here.
 * Take the names from its source, never from an entity id.
 */
export const EQUIPMENT: Record<string, Integration | undefined> = {
  // github.com/dahlb/ha_carrier, 3.7.5. `idu_var` and `odu_var` exist only for equipment that varies its speed.
  ha_carrier: {
    tested: true,
    places: {
      burner: { part: 'burner' },
      idu_var: { part: 'burner', as: 'effort', speeds: 'many' },
      odu_var: { part: 'air_conditioner', as: 'effort', speeds: 'many' },
      airflow: { part: 'fan', as: 'airflow' },
      filter_remaining: { part: 'filter', as: 'remaining' },
      humidifier_running: { part: 'humidifier', as: 'entity' },
      humidifier_remaining: { part: 'humidifier', as: 'remaining' },
      uv_lamp_remaining: { part: 'uv_lamp', as: 'remaining' },
      indoor_unit_lockout: { fault: 'Indoor unit locked out' },
      outdoor_unit_lockout: { fault: 'Outdoor unit locked out' },
    },
  },
  // Home Assistant's own, for Trane and American Standard. The speed exists only for a variable compressor.
  nexia: {
    tested: false,
    places: { current_compressor_speed: { part: 'air_conditioner', as: 'effort', speeds: 'many' } },
  },
};

/** Integrations that put a car's climate control in the same list as thermostats. */
export const VEHICLES: ReadonlySet<string> = new Set([
  'bmw_connected_drive', 'fordpass', 'kia_uvo', 'mbapi2020', 'mercedesme', 'nissan_leaf', 'renault', 'subaru', 'tesla_custom',
  'tesla_fleet', 'teslemetry', 'tessie', 'toyota', 'volkswagencarnet', 'volvo',
]);

/** Integrations that report on the air outdoors, so their sensors never belong to a room. */
export const OUTDOOR_AIR: ReadonlySet<string> = new Set(['airnow', 'airvisual', 'google_air_quality', 'openweathermap', 'waqi']);

/** The scale of an outdoor index, when its integration leaves no doubt. One integration can offer two that run in opposite directions. */
export function scaleOf(entry: EntityEntry | undefined, name: string): OutdoorAirConfig['scale'] {
  const { platform, translation_key: key } = entry ?? {};
  // Google names the country of its local index only in the entity's name. Its universal index is best at 100.
  if (platform === 'google_air_quality') return key === 'local_aqi' && /\bUS\b/.test(name) ? 'us_aqi' : undefined;
  // AirNow is run by the agency whose scale it is.
  return platform === 'airnow' ? 'us_aqi' : undefined;
}
