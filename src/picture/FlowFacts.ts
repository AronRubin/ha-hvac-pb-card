import type { PartStatus } from '../analysis/PartStatus.ts';
import { stageOf, type Stage } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import type { Level } from '../analysis/AirLevels.ts';
import type { PartKind, WeatherReadings } from '../model/House.ts';
import { airflowUnit, UNKNOWN, valueOf } from '../model/Reading.ts';
import { gapTo } from '../model/ZoneReadings.ts';

/** The weather outdoors, taken apart so that a theme can draw each piece. */
export interface Weather {
  cover: 'clear' | 'partly' | 'overcast' | 'storm' | 'fog' | 'unknown';
  falling?: 'rain' | 'heavy rain' | 'snow' | 'sleet';
  lightning?: true;
  windy?: true;
}

const WEATHER: Record<string, Weather | undefined> = {
  sunny: { cover: 'clear' },
  'clear-night': { cover: 'clear' },
  partlycloudy: { cover: 'partly' },
  cloudy: { cover: 'overcast' },
  fog: { cover: 'fog' },
  windy: { cover: 'clear', windy: true },
  'windy-variant': { cover: 'partly', windy: true },
  rainy: { cover: 'overcast', falling: 'rain' },
  pouring: { cover: 'storm', falling: 'heavy rain' },
  snowy: { cover: 'overcast', falling: 'snow' },
  'snowy-rainy': { cover: 'overcast', falling: 'sleet' },
  hail: { cover: 'storm', falling: 'sleet' },
  lightning: { cover: 'storm', lightning: true },
  'lightning-rainy': { cover: 'storm', falling: 'rain', lightning: true },
};

export type Daylight = 'night' | 'dawn' | 'day' | 'dusk';

/** The sun this many degrees above or below the horizon still colours the sky. */
const TWILIGHT = 6;

/** Walls lose heat in proportion to the difference across them; this many °F apart draws the widest bands. */
const FULL_LOSS = 80;
/** Closer than this, in °F, nothing worth drawing crosses the walls. */
const NO_LOSS = 4;
/** Below and above these, in °F, it looks cold or hot outdoors. */
const COLD = 36;
const HOT = 85;

/**
 * What every theme's flow picture shows, whatever it looks like. A theme decides how to draw these facts
 * and never works out more, so no theme can know something another does not.
 */
export class FlowFacts {
  /** The parts this system has. A picture shows only these. */
  readonly parts: ReadonlySet<PartKind>;
  /** What each part is doing or has left, for a closer look. */
  readonly statuses: readonly PartStatus[];
  /** Whether a humidifier is adding water. */
  readonly humidifying: boolean;
  /** Which source is at work. Undefined while resting, and while nothing is known. */
  readonly mode?: 'heat' | 'cool';
  /** Whether each heater is at work, and how hard. `on` is missing while the system heats and nothing says which one does. */
  readonly heaters: ReadonlyMap<PartKind, { on?: boolean; stage?: Stage }>;
  /** What the unit outdoors does, if there is one. A heat pump takes heat in there while it heats. */
  readonly outdoorUnit?: 'cooling' | 'heating' | 'defrosting' | 'resting' | 'unknown';
  /** True when the thermostat says nothing, so the picture must not look at rest. */
  readonly silent: boolean;
  /** Whether air goes round. Undefined when unknown. */
  readonly moving?: boolean;
  /** Share of the fan's maximum. Undefined when only "moving" is known. */
  readonly flow?: number;
  readonly flowText?: string;
  readonly stage?: Stage;
  /** Heat the source delivers, as a share of its maximum. */
  readonly delivered?: number;
  /** Heat crossing the walls, as a share of the widest band. Above 0 it leaves, below 0 it comes in. Estimated. */
  readonly throughWalls: number;
  readonly indoors?: string;
  /** The gap in words when it is worth showing, and its direction. */
  readonly gap?: { text: string; cold: boolean };
  readonly outdoors?: string;
  /** How it looks outdoors. Mild when the temperature is not known. */
  readonly feels: 'cold' | 'mild' | 'hot';
  readonly weather: Weather;
  readonly daylight: Daylight;
  /** Whether the sun stands above the horizon. The sky is still light for a while after it has set. */
  readonly sunUp: boolean;
  /** Outdoor air on a scale the card knows. */
  readonly outdoorAir?: { text: string; level: Level };
  readonly openings: 'none' | 'closed' | 'open';
  /** The part or opening a finding is about. */
  readonly marked?: { about: PartKind | 'opening'; kind: 'fault' | 'warning' };
  /** The whole picture in words. */
  readonly description: string;

  constructor(story: Story) {
    const { system, house, formats, activity } = story;
    this.parts = system.parts;
    this.statuses = story.parts;
    this.humidifying = system.humidifiers.some(({ running }) => valueOf(running));
    this.silent = system.zones[0]!.activity.mark === 'unknown';
    if (activity === 'heating' || activity === 'cooling') this.mode = activity === 'heating' ? 'heat' : 'cool';

    const heats = activity === 'heating' || activity === 'defrosting';
    this.heaters = new Map(system.heaters.map(({ kind, running, effort }) => {
      const on = heats ? valueOf(running) : false;
      const share = on ? valueOf(effort) : undefined;
      return [kind, { ...(on !== undefined && { on }), ...(share !== undefined && { stage: stageOf(share) }) }];
    }));
    const pump = this.heaters.get('heat_pump');
    if (pump || system.parts.has('air_conditioner'))
      this.outdoorUnit = this.mode === 'cool' ? 'cooling' : !pump ? 'resting'
        : activity === 'defrosting' ? 'defrosting' : pump.on ? 'heating' : pump.on === undefined ? 'unknown' : 'resting';

    const airflow = valueOf(system.airflow);
    if (airflow !== undefined && system.maxAirflow) {
      this.flow = Math.min(1, airflow / system.maxAirflow);
      this.moving = this.flow > 0.05;
      if (this.moving) this.flowText = `${formats.number(airflow)} ${airflowUnit(system.airflow)}`.trim();
    } else if (!this.silent) this.moving = this.mode !== undefined || activity === 'fan';

    if (this.mode) {
      const effort = valueOf(system.effort[this.mode]);
      if (effort !== undefined) this.stage = stageOf(effort);
      this.delivered = effort ?? 0.6;
    }

    const zone = system.zones[0]!;
    const [indoors, outdoors, target] = [valueOf(zone.temperature), valueOf(house.weather.here ?? UNKNOWN) ?? valueOf(house.weather.temperature), valueOf(zone.target)];
    const celsius = house.temperatureUnit === '°C';
    const degree = celsius ? 1.8 : 1;
    if (indoors !== undefined) this.indoors = formats.degrees(indoors);
    if (outdoors !== undefined) this.outdoors = formats.degrees(outdoors);
    const fahrenheit = outdoors === undefined ? undefined : outdoors * degree + (celsius ? 32 : 0);
    this.feels = fahrenheit === undefined || (fahrenheit > COLD && fahrenheit < HOT) ? 'mild' : fahrenheit <= COLD ? 'cold' : 'hot';
    const difference = indoors === undefined || outdoors === undefined ? 0 : (indoors - outdoors) * degree;
    this.throughWalls = Math.abs(difference) < NO_LOSS ? 0 : Math.max(-1, Math.min(1, difference / FULL_LOSS));
    if (indoors !== undefined && target) {
      const gap = gapTo(target, indoors);
      if (Math.abs(gap) * degree >= 1.5)
        this.gap = { text: `${formats.gap(gap)} from ${formats.degrees(gap < 0 ? target.low : target.high)}`, cold: gap < 0 };
    }

    this.weather = WEATHER[house.weather.condition ?? ''] ?? { cover: 'unknown' };
    this.daylight = daylightAt(house.weather.sun, formats.minutesOfDay(story.now));
    this.sunUp = house.weather.sun ? house.weather.sun.elevation > 0 : this.daylight !== 'night';
    const { outdoors: air } = story.air;
    if (air) this.outdoorAir = { text: `${air.scale === 'pm25' ? 'PM2.5' : 'AQI'} ${Math.round(air.now)}`, level: air.level };
    this.openings = story.air.openings.open.length ? 'open' : house.openings.length ? 'closed' : 'none';
    const about = story.findings.find((finding) => finding.about);
    if (about) this.marked = { about: about.about!, kind: about.kind === 'fault' ? 'fault' : 'warning' };
    this.description = this.#describe(story.firstRead.headline);
  }

  #describe(headline: string): string {
    const walls = this.throughWalls > 0 ? 'Heat is leaving through the walls and roof' : this.throughWalls < 0 && 'Heat is coming in from outdoors';
    return [
      headline,
      this.indoors && `${this.indoors} indoors${this.gap ? `, ${this.gap.text}` : ''}`,
      this.outdoors && `${this.outdoors} outdoors`,
      this.flowText ? `Air goes round at ${this.flowText}` : this.moving && 'Air is going round',
      walls,
      this.openings === 'open' && 'A window is open',
    ].filter(Boolean).join('. ') + '.';
  }
}

/** From the sun itself where Home Assistant follows it, because five o'clock is dark in one season and bright in another. */
function daylightAt(sun: WeatherReadings['sun'], minutesOfDay: number): Daylight {
  if (sun) return sun.elevation < -TWILIGHT ? 'night' : sun.elevation > TWILIGHT ? 'day' : sun.rising ? 'dawn' : 'dusk';
  const hour = minutesOfDay / 60;
  return hour < 6 || hour >= 20 ? 'night' : hour < 8.5 ? 'dawn' : hour < 17 ? 'day' : 'dusk';
}
