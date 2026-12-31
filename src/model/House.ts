import type { Reading } from './Reading.ts';
import type { Series } from './Series.ts';
import type { Volume } from './Typical.ts';
import type { Activity, ZoneReadings } from './ZoneReadings.ts';

/** The house and everything read about it at one moment (see docs/system-model.md). */
export interface House {
  /** Unit of every temperature in the house. Readings in another unit are converted when they are read. */
  temperatureUnit: '°F' | '°C';
  volume: Volume;
  weather: WeatherReadings;
  outdoorAir: OutdoorAir[];
  rooms: Room[];
  openings: Opening[];
  exhaustFans: Switchable[];
  extras: Extra[];
  systems: SystemReadings[];
}

/** A sensor the card has no explanation for. Shown in the details as it is, and never judged. */
export interface Extra {
  name: string;
  says: Reading<string>;
}

export interface WeatherReadings {
  /** What work is judged against. */
  temperature: Reading<number>;
  /** From a sensor outdoors, if the owner has one. Only shown, because a sensor on a wall may stand in the sun. */
  here?: Reading<number>;
  condition?: string;
  temperatures: Series<number>;
  /** Where the sun stands, if Home Assistant follows it: degrees above the horizon, and whether it is still climbing. */
  sun?: { elevation: number; rising: boolean };
}

/** Outdoor air is only judged on a scale that is known, because some indexes run backwards. */
export interface OutdoorAir {
  name: string;
  scale: 'us_aqi' | 'pm25' | 'unknown';
  value: Reading<number>;
  /** Its value as Home Assistant writes it. Only a pollutant has a unit, an index has none. */
  says: string;
  unit?: string;
  past: Series<number>;
}

export interface Room {
  name: string;
  /** The main zone, whose target decides whether the room is comfortable, if the owner chose one. */
  zone?: string;
  temperature: Reading<number>;
  humidity: Reading<number>;
  particles: Reading<number>;
  co2: Reading<number>;
  temperatures: Series<number>;
  humidities: Series<number>;
  particlesPast: Series<number>;
  extras: Extra[];
}

export interface Opening {
  id: string;
  name: string;
  open: Reading<boolean>;
  /** The zone whose rooms it opens, if the owner said so. */
  zone?: string;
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

/** Parts that wear out and are replaced. A humidifier's is its pad. */
export type WearingPart = 'filter' | 'humidifier' | 'uv_lamp' | 'electrostatic_cell';

/**
 * What a source's effort can be put in words as: an amount, one of two stages, or nothing. Nothing with one speed, and
 * nothing when the effort is only assumed.
 */
export type Levels = 'amount' | 'stages' | 'none';

/** What can warm the air. A heat pump cools as well. */
export type HeaterKind = 'burner' | 'electric_heater' | 'heat_pump';

export type PartKind = HeaterKind | 'air_conditioner' | 'fan' | WearingPart;

/** Equipment that stands in the room it warms or cools and has no ducts. */
export type UnitKind = 'space_heater' | 'wall_unit';

export const UNIT_KINDS: readonly UnitKind[] = ['space_heater', 'wall_unit'];

export interface SystemReadings {
  /** The first zone's, which no other system has. */
  id: string;
  /** What to call it beside another system: the owner's name for it, or its zones'. */
  name: string;
  /** Its name in a few letters. Left out when it goes by several zones. */
  short?: string;
  /** Set for equipment in a room, with the zone of another system whose room that is, if it is one. */
  inRoom?: { kind: UnitKind; zone?: string };
  zones: ZoneReadings[];
  /** What the equipment does for all its zones together, now and before. Shared equipment is counted once. */
  activity: Reading<Activity>;
  activities: Series<Activity>;
  parts: ReadonlySet<PartKind>;
  /** Parts of a type this card does not know, by name. */
  otherParts: string[];
  airflow: Reading<number>;
  airflows: Series<number>;
  /** The most the fan moves: entered by the owner or typical, raised once more has been seen twice. */
  maxAirflow?: number;
  /** What warms the house, the main one first. */
  heaters: Heater[];
  /** The effort of the source that answers the call, as a share of its own maximum. */
  effort: { heat: Reading<number>; cool: Reading<number> };
  efforts: { heat: Series<number>; cool: Series<number> };
  levels: { heat: Levels; cool: Levels };
  /** Whether an effort was assumed because the source ran without giving a number. */
  effortsEstimated: { heat: Series<boolean>; cool: Series<boolean> };
  /** Share of its life that each part that wears out has left. A part without a reading is in here as unknown. */
  lives: ReadonlyMap<WearingPart, Reading<number>>;
  humidifiers: Switchable[];
  faults: Fault[];
  extras: Extra[];
}

export interface Heater {
  kind: HeaterKind;
  /** Beside a heat pump, any other heater is its backup. */
  backup: boolean;
  /** Whether it is the one at work while the system heats. Unknown when there are several and nothing says which. */
  running: Reading<boolean>;
  effort: Reading<number>;
  levels: Levels;
}

export interface ForecastHour {
  at: number;
  temperature: number;
  condition?: string;
}
