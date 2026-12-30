/**
 * What the user's dashboard stores. PROVISIONAL until setup is designed: only the use of lists is settled,
 * so that a second system or zone never needs a new shape.
 */
export interface HvacCardConfig {
  type: string;
  weather?: string;
  systems: { zones: { entity: string }[] }[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Checks a stored configuration. The messages are shown to the user on the dashboard. */
export function parseConfig(raw: unknown): HvacCardConfig {
  if (!isObject(raw)) throw new Error('The card has no configuration.');
  const { systems, weather } = raw;
  if (!Array.isArray(systems) || systems.length === 0) throw new Error('Add at least one system under "systems".');
  for (const system of systems) {
    const zones: unknown = isObject(system) ? system.zones : undefined;
    if (!Array.isArray(zones) || zones.length === 0) throw new Error('Each system needs at least one zone under "zones".');
    for (const zone of zones) {
      const entity: unknown = isObject(zone) ? zone.entity : undefined;
      if (typeof entity !== 'string' || !entity.startsWith('climate.'))
        throw new Error('Each zone needs an "entity" that is a thermostat, such as climate.living_room.');
    }
  }
  if (weather !== undefined && (typeof weather !== 'string' || !weather.startsWith('weather.')))
    throw new Error('"weather" must be a weather entity, such as weather.home.');
  return raw as unknown as HvacCardConfig;
}
