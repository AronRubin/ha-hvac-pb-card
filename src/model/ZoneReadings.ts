import type { Reading } from './Reading.ts';
import type { Series } from './Series.ts';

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
}

/** Gap to target: 0 anywhere inside the held range, negative when too cold. */
export const gapTo = (target: Target, temperature: number): number =>
  temperature < target.low ? temperature - target.low : temperature > target.high ? temperature - target.high : 0;
