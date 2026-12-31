export type Heating = 'gas' | 'electric' | 'heat_pump' | 'none';
export type ZoneCount = 1 | 2 | 3 | 4 | 6;
export type Weather = 'cold' | 'freezing' | 'mild' | 'hot' | 'smoke';
export type Trouble = 'none' | 'window' | 'lockout' | 'silent';

/** What a visitor has put together. */
export interface Blueprint {
  heating: Heating;
  cooling: boolean;
  zones: ZoneCount;
  /** A second furnace with air conditioning, for an addition to the house. */
  addition: boolean;
  spaceHeater: boolean;
  wallUnit: boolean;
  humidifier: boolean;
  uvLamp: boolean;
  electrostaticCell: boolean;
  /** Sensors in the rooms, and an index of the air outdoors. */
  sensors: boolean;
  weather: Weather;
  trouble: Trouble;
}

export const PLAIN: Blueprint = {
  heating: 'gas', cooling: true, zones: 1, addition: false, spaceHeater: false, wallUnit: false,
  humidifier: false, uvLamp: false, electrostaticCell: false, sensors: false, weather: 'cold', trouble: 'none',
};

export const HEATINGS: readonly Heating[] = ['gas', 'electric', 'heat_pump', 'none'];
export const ZONE_COUNTS: readonly ZoneCount[] = [1, 2, 3, 4, 6];
export const WEATHERS: readonly Weather[] = ['cold', 'freezing', 'mild', 'hot', 'smoke'];
export const TROUBLES: readonly Trouble[] = ['none', 'window', 'lockout', 'silent'];

/** Houses to start from, each unlike the others. */
export const STARTS: readonly { name: string; blueprint: Blueprint }[] = [
  { name: 'One furnace', blueprint: { ...PLAIN, humidifier: true, sensors: true } },
  { name: 'Heat pump with backup', blueprint: { ...PLAIN, heating: 'heat_pump', zones: 2, weather: 'freezing' } },
  { name: 'Four zones', blueprint: { ...PLAIN, zones: 4, humidifier: true, uvLamp: true, trouble: 'window' } },
  { name: 'Two furnaces and a heater', blueprint: { ...PLAIN, addition: true, spaceHeater: true } },
  { name: 'No ducts at all', blueprint: { ...PLAIN, heating: 'none', spaceHeater: true, wallUnit: true } },
  { name: 'Smoke outside', blueprint: { ...PLAIN, sensors: true, electrostaticCell: true, weather: 'smoke', trouble: 'window' } },
];

/**
 * The house that can really stand. Some choices rule others out, and a choice that is ruled out is kept, so that it
 * comes back when nothing is in its way any more.
 */
export function settle(chosen: Blueprint): Blueprint {
  if (chosen.heating === 'heat_pump') return { ...chosen, cooling: true };
  if (chosen.heating !== 'none') return chosen;
  return {
    ...chosen, cooling: false, zones: 1, addition: false, humidifier: false, uvLamp: false, electrostaticCell: false,
    wallUnit: chosen.wallUnit || !chosen.spaceHeater, trouble: chosen.trouble === 'lockout' ? 'none' : chosen.trouble,
  };
}

/** A house in an address, so that it can be shared. Only what differs from the plain one is written. */
export function toQuery(blueprint: Blueprint): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(blueprint))
    if (value !== PLAIN[key as keyof Blueprint]) query.set(key, typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value));
  return query.toString();
}

/** Reads such an address. Anything it doesn't know is left as in the plain house. */
export function fromQuery(query: URLSearchParams): Blueprint {
  const one = <T extends string | number>(key: keyof Blueprint, choices: readonly T[]): T => choices.find((choice) => String(choice) === query.get(key)) ?? (PLAIN[key] as T);
  const flag = (key: keyof Blueprint): boolean => (query.has(key) ? query.get(key) === 'yes' : (PLAIN[key] as boolean));
  return {
    heating: one('heating', HEATINGS), cooling: flag('cooling'), zones: one('zones', ZONE_COUNTS), addition: flag('addition'),
    spaceHeater: flag('spaceHeater'), wallUnit: flag('wallUnit'), humidifier: flag('humidifier'), uvLamp: flag('uvLamp'),
    electrostaticCell: flag('electrostaticCell'), sensors: flag('sensors'), weather: one('weather', WEATHERS), trouble: one('trouble', TROUBLES),
  };
}
