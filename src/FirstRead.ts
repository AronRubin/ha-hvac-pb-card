import type { Reading } from './model/Reading.ts';
import type { Activity, ZoneReadings } from './model/ZoneReadings.ts';

const HEADLINE: Record<Activity, string> = {
  heating: 'Heating',
  cooling: 'Cooling',
  defrosting: 'Defrosting',
  drying: 'Drying the air',
  fan: 'Fan only',
  resting: 'Resting',
  off: 'Off',
};

/**
 * What the card says before anyone touches it. A first version: it states the facts and
 * does not yet compare them with a Baseline.
 */
export class FirstRead {
  readonly headline: string;
  readonly sentence: string;

  constructor(zone: ZoneReadings, outdoor: Reading<number>) {
    this.headline = zone.activity.mark === 'unknown' ? 'No word from the thermostat' : HEADLINE[zone.activity.value];
    const facts = [
      zone.temperature.mark !== 'unknown' && `The house is at ${degrees(zone.temperature.value)}`,
      zone.target.mark !== 'unknown' && `the target is ${degrees(zone.target.value)}`,
      outdoor.mark !== 'unknown' && `it is ${degrees(outdoor.value)} outside`,
    ].filter((fact) => fact !== false);
    const text = facts.join(', ');
    this.sentence = text && `${text[0]!.toUpperCase()}${text.slice(1)}.`;
  }
}

const degrees = (value: number): string => `${String(Math.round(value)).replace('-', '−')}°`;
