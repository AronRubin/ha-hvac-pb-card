import { valueOf, type Reading } from './Reading.ts';
import type { Floor, RoomKind } from './RoomKind.ts';
import { Series } from './Series.ts';

export type Activity = 'heating' | 'cooling' | 'defrosting' | 'drying' | 'fan' | 'resting' | 'off';

/** What a Zone holds the rooms at: one temperature, or a range with room between the two. */
export interface Target {
  low: number;
  high: number;
}

/** What one Zone reports about itself, now and before. */
export interface ZoneReadings {
  id: string;
  name: string;
  /** Its name in a few letters, unlike any other in the house. */
  short?: string;
  /** False while the thermostat itself is silent. Many report all the time and never say what they are doing. */
  reporting: boolean;
  activity: Reading<Activity>;
  temperature: Reading<number>;
  humidity: Reading<number>;
  target: Reading<Target>;
  preset?: string;
  /** When the schedule next changes something, in minutes after midnight, if the thermostat says so. */
  nextChange?: number;
  activities: Series<Activity>;
  temperatures: Series<number>;
  humidities: Series<number>;
  targets: Series<Target>;
  /** Where the picture puts it and what it furnishes it with. */
  floor?: Floor;
  kind?: RoomKind;
}

/** What answers a zone's call, the most telling first. */
const WORKING: readonly Activity[] = ['defrosting', 'heating', 'cooling', 'drying'];

/**
 * What shared equipment does for all its zones: whatever it does for one of them. While a zone is silent the equipment
 * may be running for that one, so the rest of them resting proves nothing.
 */
export function doneFor(zones: readonly (Activity | undefined)[]): Activity | undefined {
  const working = WORKING.find((activity) => zones.includes(activity));
  if (working || zones.includes(undefined)) return working;
  return (['fan', 'resting', 'off'] as const).find((activity) => zones.includes(activity));
}

export function togetherFor(zones: readonly ZoneReadings[]): { activity: Reading<Activity>; activities: Series<Activity> } {
  const [first] = zones;
  if (zones.length === 1) return { activity: first!.activity, activities: first!.activities };
  const done = doneFor(zones.map(({ activity }) => valueOf(activity)));
  return {
    activity: zones.find(({ activity }) => valueOf(activity) === done)!.activity,
    activities: Series.combined(zones.map(({ activities }) => activities), doneFor),
  };
}

/** Gap to target: 0 anywhere inside the held range, negative when too cold. */
export const gapTo = (target: Target, temperature: number): number =>
  temperature < target.low ? temperature - target.low : temperature > target.high ? temperature - target.high : 0;
