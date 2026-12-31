import type { WearingPart } from './model/House.ts';

/**
 * What the user's dashboard stores. PROVISIONAL until setup is designed: only the use of lists is settled,
 * so that a second system, zone or sensor never needs a new shape.
 */
export interface HvacCardConfig {
  type: string;
  weather?: string;
  /** House volume, in ft³ or m³ to match the airflow's unit. */
  volume?: number;
  rooms?: RoomConfig[];
  outdoor_air?: { entity: string; scale?: 'us_aqi' | 'pm25' }[];
  openings?: NamedEntity[];
  exhaust_fans?: NamedEntity[];
  systems: SystemConfig[];
}

export interface NamedEntity {
  entity: string;
  name?: string;
}

export interface RoomConfig {
  name: string;
  temperature?: string;
  humidity?: string;
  particles?: string;
  co2?: string;
}

export interface SystemConfig {
  zones: { entity: string }[];
  parts?: PartConfig[];
  faults?: NamedEntity[];
}

export type PartConfig =
  | SourceConfig
  | { type: 'fan'; airflow?: string; max_airflow?: number }
  | WearingPartConfig;

/** Something that wears out. `remaining` is the percent of its life that is left, for a humidifier that of its pad. */
export interface WearingPartConfig {
  type: WearingPart;
  remaining?: string;
  /** What says whether a humidifier runs. */
  entity?: string;
}

/** Something that makes or moves heat. */
export interface SourceConfig {
  type: 'burner' | 'air_conditioner';
  effort?: string;
  /** Percent to assume while it runs without giving a number. */
  effort_when_unreported?: number;
}

const PART_TYPES = ['burner', 'air_conditioner', 'fan', 'filter', 'humidifier', 'uv_lamp', 'electrostatic_cell'];
const AIR_SCALES = ['us_aqi', 'pm25'];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isEntity = (value: unknown): value is string => typeof value === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(value);

/** Checks a stored configuration. The messages are shown to the user on the dashboard. */
export function parseConfig(raw: unknown): HvacCardConfig {
  if (!isObject(raw)) throw new Error('The card has no configuration.');
  const { systems, weather, volume } = raw;
  if (!Array.isArray(systems) || systems.length === 0) throw new Error('Add at least one system under "systems".');
  for (const system of systems) {
    const zones: unknown = isObject(system) ? system.zones : undefined;
    if (!Array.isArray(zones) || zones.length === 0) throw new Error('Each system needs at least one zone under "zones".');
    for (const zone of zones) {
      const entity: unknown = isObject(zone) ? zone.entity : undefined;
      if (typeof entity !== 'string' || !entity.startsWith('climate.'))
        throw new Error('Each zone needs an "entity" that is a thermostat, such as climate.living_room.');
    }
    for (const part of list(system, 'parts')) {
      if (!PART_TYPES.includes(String(part.type)))
        throw new Error(`Each part needs a "type": ${PART_TYPES.join(', ')}.`);
      optionalEntities(part, 'parts', ['effort', 'airflow', 'remaining', 'entity']);
      optionalNumbers(part, ['effort_when_unreported', 'max_airflow']);
    }
    for (const fault of list(system, 'faults')) requireEntity(fault, 'faults');
  }
  if (weather !== undefined && (typeof weather !== 'string' || !weather.startsWith('weather.')))
    throw new Error('"weather" must be a weather entity, such as weather.home.');
  if (volume !== undefined) optionalNumbers(raw, ['volume']);
  for (const room of list(raw, 'rooms')) {
    if (typeof room.name !== 'string' || !room.name) throw new Error('Each room needs a "name".');
    optionalEntities(room, 'rooms', ['temperature', 'humidity', 'particles', 'co2']);
  }
  for (const air of list(raw, 'outdoor_air')) {
    requireEntity(air, 'outdoor_air');
    if (air.scale !== undefined && !AIR_SCALES.includes(String(air.scale)))
      throw new Error(`"scale" under "outdoor_air" can be ${AIR_SCALES.join(' or ')}. Leave it out for any other scale.`);
  }
  for (const key of ['openings', 'exhaust_fans']) for (const item of list(raw, key)) requireEntity(item, key);
  return raw as unknown as HvacCardConfig;
}

function list(owner: unknown, key: string): Record<string, unknown>[] {
  const items = isObject(owner) ? owner[key] : undefined;
  if (items === undefined) return [];
  if (!Array.isArray(items) || !items.every(isObject)) throw new Error(`"${key}" must be a list.`);
  return items;
}

function requireEntity(item: Record<string, unknown>, where: string): void {
  if (!isEntity(item.entity)) throw new Error(`Everything under "${where}" needs an "entity".`);
}

function optionalEntities(item: Record<string, unknown>, where: string, keys: string[]): void {
  for (const key of keys)
    if (item[key] !== undefined && !isEntity(item[key])) throw new Error(`"${key}" under "${where}" must be an entity.`);
}

function optionalNumbers(item: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && !(typeof value === 'number' && value > 0)) throw new Error(`"${key}" must be a number above 0.`);
  }
}
