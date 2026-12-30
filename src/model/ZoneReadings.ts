import type { Reading } from './Reading.ts';

export type Activity = 'heating' | 'cooling' | 'defrosting' | 'drying' | 'fan' | 'resting' | 'off';

/** What one Zone reports about itself right now. */
export interface ZoneReadings {
  activity: Reading<Activity>;
  temperature: Reading<number>;
  target: Reading<number>;
}
