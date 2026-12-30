import type { HvacCardConfig } from '../../src/HvacCardConfig.ts';

/** A moment in an invented home, with the hours before and after it. */
export interface Scenario {
  id: string;
  title: string;
  /** Local time of day at which the scenario stands, as "HH:MM". */
  clock: string;
  temperatureUnit: '°F' | '°C';
  /** How the card is set up for this home. */
  config: Omit<HvacCardConfig, 'type'>;
  entities: Record<string, ScenarioEntity>;
  /** Hourly forecast per weather entity: hours ahead, temperature, condition. */
  forecast?: Record<string, [hoursAhead: number, temperature: number, condition: string][]>;
}

export interface ScenarioEntity {
  /** Attributes that stay the same throughout. */
  attributes: Record<string, unknown>;
  /** Oldest first. The last entry is the state now. Attributes given here add to the fixed ones. */
  past: [hoursAgo: number, state: string, attributes?: Record<string, unknown>][];
}
