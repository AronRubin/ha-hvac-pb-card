import type { HeaterKind, PartKind, WearingPart } from './model/House.ts';

/**
 * What the user's dashboard stores (docs/setup.md). The house is a block of its own, and the look sits beside it
 * (docs/adr/0006). Once the card is public, names are only added, never changed or reused.
 */
export interface HvacCardConfig {
  type: string;
  /** Lines over the runs in the chart, so that heat, cool and fan can be told apart without colour. */
  pattern_fill?: boolean;
  house: HouseDescription;
}

/** What the owner has entered about the house and its equipment. */
export interface HouseDescription {
  version?: number;
  weather?: string;
  /** Shows the temperature outdoors now. Work is still judged against the weather source. */
  outdoor_temperature?: string;
  /** In ft² or m², and ft or m, as the home is set. */
  floor_area?: number;
  ceiling_height?: number;
  /** In ft³ or m³. Used instead of area times height. */
  volume?: number;
  rooms?: RoomConfig[];
  outdoor_air?: OutdoorAirConfig[];
  openings?: NamedEntity[];
  exhaust_fans?: NamedEntity[];
  extras?: NamedEntity[];
  systems: SystemConfig[];
}

export interface NamedEntity {
  entity: string;
  name?: string;
}

/** One sensor or several. The dialog always saves a list; someone writing YAML may give a single one. */
export type Sensors = string | string[];

export interface RoomConfig {
  name: string;
  temperature?: Sensors;
  humidity?: Sensors;
  particles?: Sensors;
  co2?: Sensors;
  extras?: NamedEntity[];
}

/** Without a scale the number is shown, but not judged, because some indexes run backwards. */
export interface OutdoorAirConfig {
  entity: string;
  scale?: 'us_aqi' | 'pm25';
}

export interface SystemConfig {
  zones: NamedEntity[];
  parts?: PartConfig[];
  faults?: NamedEntity[];
  extras?: NamedEntity[];
}

export type PartConfig = SourceConfig | FanConfig | WearingPartConfig;

export interface FanConfig {
  type: 'fan';
  airflow?: string;
  max_airflow?: number;
}

/** Something that wears out. `remaining` is the percent of its life that is left, for a humidifier that of its pad. */
export interface WearingPartConfig {
  type: WearingPart;
  remaining?: string;
  /** What says whether a humidifier runs. */
  entity?: string;
}

export type Speeds = 'one' | 'two' | 'many';

/** Something that makes or moves heat. */
export interface SourceConfig {
  type: HeaterKind | 'air_conditioner';
  /** A sensor in percent, one that names the stage, or one in any other unit together with `max_effort`. */
  effort?: string;
  /** What that sensor shows when the source works its hardest, unless it is in percent. */
  max_effort?: number;
  speeds?: Speeds;
  /** Percent to assume while it runs without giving a number, instead of what its speeds suggest. */
  effort_when_unreported?: number;
}

/** The shape this card writes. It reads every older one. */
export const VERSION = 1;

/** The parts this card can explain. A stored part of another type is kept, and only named. */
export const PART_KINDS: readonly PartKind[] = ['burner', 'electric_heater', 'heat_pump', 'air_conditioner', 'fan', 'filter', 'humidifier', 'uv_lamp', 'electrostatic_cell'];
export const isKnownPart = (part: { type: string }): part is PartConfig => (PART_KINDS as readonly string[]).includes(part.type);

const SPEEDS = ['one', 'two', 'many'];
const AIR_SCALES = ['us_aqi', 'pm25'];

export const sensorsOf = (sensors: Sensors | undefined): string[] => (sensors === undefined ? [] : Array.isArray(sensors) ? sensors : [sensors]);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isEntity = (value: unknown): value is string => typeof value === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(value);

/** Checks a stored configuration. The messages are shown to the user on the dashboard and in the dialog. */
export function parseConfig(raw: unknown): HvacCardConfig {
  if (!isObject(raw)) throw new Error('The card has no configuration.');
  const { house } = raw;
  if (!isObject(house)) throw new Error('Describe the house under "house", with its "systems".');
  const { systems, weather, version } = house;
  if (typeof version === 'number' && version > VERSION)
    throw new Error('These settings were saved by a newer version of the card. Update the card, or reload the page.');
  if (!Array.isArray(systems)) throw new Error('"systems" under "house" must be a list.');
  for (const system of systems) {
    const zones: unknown = isObject(system) ? system.zones : undefined;
    if (!Array.isArray(zones) || zones.length === 0) throw new Error('Each system needs at least one zone under "zones".');
    for (const zone of zones) {
      const entity: unknown = isObject(zone) ? zone.entity : undefined;
      if (typeof entity !== 'string' || !entity.startsWith('climate.'))
        throw new Error('Each zone needs an "entity" that is a thermostat, such as climate.living_room.');
    }
    for (const part of list(system, 'parts')) {
      if (typeof part.type !== 'string' || !part.type) throw new Error(`Each part needs a "type", such as ${PART_KINDS.join(', ')}.`);
      if (!isKnownPart({ type: part.type })) continue;
      optionalEntities(part, 'parts', ['effort', 'airflow', 'remaining', 'entity']);
      optionalNumbers(part, ['effort_when_unreported', 'max_effort', 'max_airflow']);
      if (part.speeds !== undefined && !SPEEDS.includes(String(part.speeds)))
        throw new Error(`"speeds" can be ${SPEEDS.join(', ')}. Leave it out when you don't know.`);
    }
    for (const key of ['faults', 'extras']) for (const item of list(system, key)) requireEntity(item, key);
  }
  if (weather !== undefined && (typeof weather !== 'string' || !weather.startsWith('weather.')))
    throw new Error('"weather" must be a weather entity, such as weather.home.');
  optionalEntities(house, 'house', ['outdoor_temperature']);
  optionalNumbers(house, ['floor_area', 'ceiling_height', 'volume']);
  for (const room of list(house, 'rooms')) {
    if (typeof room.name !== 'string' || !room.name) throw new Error('Each room needs a "name".');
    for (const key of ['temperature', 'humidity', 'particles', 'co2']) {
      const sensors = Array.isArray(room[key]) ? room[key] : room[key] === undefined ? [] : [room[key]];
      if (!sensors.every(isEntity)) throw new Error(`"${key}" under "rooms" must be an entity, or a list of them.`);
    }
    for (const item of list(room, 'extras')) requireEntity(item, 'extras');
  }
  for (const air of list(house, 'outdoor_air')) {
    requireEntity(air, 'outdoor_air');
    if (air.scale !== undefined && !AIR_SCALES.includes(String(air.scale)))
      throw new Error(`"scale" under "outdoor_air" can be ${AIR_SCALES.join(' or ')}. Leave it out for any other scale.`);
  }
  for (const key of ['openings', 'exhaust_fans', 'extras']) for (const item of list(house, key)) requireEntity(item, key);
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
