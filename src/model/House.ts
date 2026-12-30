import type { Reading } from './Reading.ts';
import type { Series } from './Series.ts';
import type { ZoneReadings } from './ZoneReadings.ts';

/** The house and everything read about it at one moment (see docs/system-model.md). */
export interface House {
  /** Unit of every temperature in the house. Readings in another unit are converted when they are read. */
  temperatureUnit: '°F' | '°C';
  volume?: number;
  weather: WeatherReadings;
  outdoorAir: OutdoorAir[];
  rooms: Room[];
  openings: Opening[];
  exhaustFans: Switchable[];
  systems: SystemReadings[];
}

export interface WeatherReadings {
  temperature: Reading<number>;
  condition?: string;
  temperatures: Series<number>;
}

/** Outdoor air is only judged on a scale that is known, because some indexes run backwards. */
export interface OutdoorAir {
  scale: 'us_aqi' | 'pm25' | 'unknown';
  value: Reading<number>;
}

export interface Room {
  name: string;
  temperature: Reading<number>;
  humidity: Reading<number>;
  particles: Reading<number>;
  co2: Reading<number>;
  humidities: Series<number>;
  particlesPast: Series<number>;
}

export interface Opening {
  id: string;
  name: string;
  open: Reading<boolean>;
  /** Said by the owner, never by a sensor. */
  onPurpose: boolean;
}

export interface Switchable {
  name: string;
  running: Reading<boolean>;
  past: Series<boolean>;
}

export interface Fault {
  name: string;
  present: Reading<boolean>;
}

export type PartKind = 'burner' | 'air_conditioner' | 'fan' | 'filter' | 'humidifier';

export interface SystemReadings {
  zones: ZoneReadings[];
  parts: ReadonlySet<PartKind>;
  airflow: Reading<number>;
  airflows: Series<number>;
  /** The most the fan moves: entered by the owner, or the highest seen. */
  maxAirflow?: number;
  /** Each source's own effort, as a share of its maximum. */
  effort: { heat: Reading<number>; cool: Reading<number> };
  efforts: { heat: Series<number>; cool: Series<number> };
  /** Share of the filter's life that is left. */
  filterLeft: Reading<number>;
  humidifiers: Switchable[];
  faults: Fault[];
}

export interface ForecastHour {
  at: number;
  temperature: number;
  condition?: string;
}
