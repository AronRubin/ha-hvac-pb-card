import { FirstRead } from '../FirstRead.ts';
import type { Formats } from '../Formats.ts';
import type { ForecastHour, House, Opening } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import type { Series } from '../model/Series.ts';
import type { ZoneReadings } from '../model/ZoneReadings.ts';
import { AirLevels } from './AirLevels.ts';
import { Comfort, mainZoneOf } from './Comfort.ts';
import { findingsOf, type Finding } from './Findings.ts';
import { HumidityBand, type Dampness } from './HumidityBand.ts';
import { partsOf, type PartStatus } from './PartStatus.ts';
import { HOUR, MINUTE, SPAN } from './Runs.ts';
import { SystemStory } from './SystemStory.ts';
import type { HourAhead, WeekLine } from './WeekLine.ts';

export type Section = 'chart' | 'comfort' | 'humidity' | 'air';

/** A stretch during which one target was held, or will be until the schedule changes it. */
export interface Held {
  from: number;
  to: number;
  low: number;
  high: number;
}

export interface HumidityReading {
  value: number;
  past: Series<number>;
  /** The room or zone it was read in. Left out when the one thermostat stands for the house. */
  room?: string;
  band: HumidityBand;
  dampness: Dampness;
  coldest?: number;
}

const MOST_OPEN = 2;

export interface StoryOptions {
  /** What each system's past week suggests, in the order of the systems. */
  lines?: readonly (WeekLine | undefined)[];
  /** The system whose equipment the owner wants to see. */
  shown?: string | undefined;
}

/** Everything the card says about one moment. Themes and rows draw it; none of them work anything out. */
export class Story {
  readonly house: House;
  readonly now: number;
  readonly formats: Formats;
  readonly systems: readonly SystemStory[];
  /**
   * The one drawn in the middle of the house: the one a fault is about, else the first at work, unless the owner chose.
   * Equipment that stands in a room is drawn there, so it is only this one where the house has nothing else.
   */
  readonly shown: SystemStory;
  /** Every zone in the house, whichever system serves it. */
  readonly zones: readonly ZoneReadings[];
  readonly aheadMatters: boolean;
  readonly comfort: Comfort;
  readonly air: AirLevels;
  readonly humidity?: HumidityReading;
  readonly findings: Finding[];
  readonly firstRead: FirstRead;
  /** The parts of the system that is shown. */
  readonly parts: PartStatus[];
  /** What opens by itself, most pressing first. */
  readonly comesForward: ReadonlySet<Section>;

  constructor(house: House, forecast: readonly ForecastHour[], now: number, formats: Formats, { lines = [], shown }: StoryOptions = {}) {
    this.house = house;
    this.now = now;
    this.formats = formats;
    const next = forecast.filter(({ at }) => at > now - HOUR && at < now + SPAN);
    this.systems = house.systems.map((system, n) => new SystemStory(system, next, lines[n], now));
    this.zones = house.systems.flatMap(({ zones }) => zones);
    const outside = valueOf(house.weather.temperature);
    this.aheadMatters = this.systems.some((system) => system.aheadMatters(outside));
    this.comfort = new Comfort(house);
    this.air = new AirLevels(house, now);
    const humidity = this.#humidity(forecast);
    if (humidity) this.humidity = humidity;
    this.findings = findingsOf(house, this.air, now, formats).slice(0, MOST_OPEN);
    this.shown = this.#mostTelling(shown);
    this.firstRead = new FirstRead(house, this.systems, this.air, this.findings, formats);
    this.parts = partsOf(this.shown.system, this.shown.activity, this.findings, formats);

    const sections: Section[] = [];
    if (this.air.urgent) sections.push('air');
    if (this.comfort.comesForward) sections.push('comfort');
    if (this.aheadMatters) sections.push('chart');
    this.comesForward = new Set(sections.slice(0, MOST_OPEN - this.findings.length));
  }

  /** The weather of each hour ahead, which is the same for every system. */
  get hours(): readonly HourAhead[] {
    return this.systems[0]!.ahead;
  }

  /** The coldest hour of the next twelve, when heating is what lies ahead, or the hottest when cooling is. */
  get turningPoint(): HourAhead | undefined {
    const direction = this.systems.some(({ ahead }) => ahead.some(({ call }) => call === 'cool')) ? -1 : 1;
    return this.hours.toSorted((a, b) => direction * (a.temperature - b.temperature))[0];
  }

  /** The first zone that is on its way to its target. */
  get reachesTarget(): SystemStory['reachesTarget'] {
    return this.systems.map(({ reachesTarget }) => reachesTarget).find((reached) => reached !== undefined);
  }

  /** What a zone's thermostat held over the last 12 hours and holds until its next change. */
  heldBy(zone: ZoneReadings): Held[] {
    const { now } = this;
    const held: Held[] = [];
    for (const { from, to, value } of zone.targets.stretches(now - SPAN, now)) {
      if (!value) continue;
      const last = held.at(-1);
      if (last && last.to === from && last.low === value.low && last.high === value.high) last.to = to;
      else held.push({ from, to, low: value.low, high: value.high });
    }
    const last = held.at(-1);
    if (last && last.to === now) {
      const { nextChange } = zone;
      const wait = nextChange === undefined ? SPAN : ((nextChange - this.formats.minutesOfDay(now) + 1440) % 1440 || 1440) * MINUTE;
      last.to = now + Math.min(SPAN, wait);
    }
    return held;
  }

  /** The zone a window or door opens to: as the owner said, else that of a room it is named after. */
  zoneOf({ zone, name }: Opening): ZoneReadings | undefined {
    if (this.zones.length === 1) return this.zones[0];
    const said = this.zones.find(({ id }) => id === zone);
    if (said) return said;
    const about = (words: string) => name.toLowerCase().includes(words.toLowerCase());
    const room = this.house.rooms.find((one) => one.zone && about(one.name));
    return room ? mainZoneOf(room, this.zones) : this.zones.find((one) => about(one.name));
  }

  /** House volumes of air through the filters in the last 24 hours. Needs a full day of airflow from each system that has one. */
  get filterPasses(): number | undefined {
    const filtering = this.systems.filter(({ system: { parts, airflows } }) => parts.has('filter') || airflows.points.length > 0);
    const volumes = filtering.map(({ airInADay }) => airInADay);
    if (!volumes.length || volumes.includes(undefined)) return undefined;
    return volumes.reduce<number>((sum, volume) => sum + volume!, 0) / this.house.volume.value;
  }

  /** Life left of the filter that is nearest to its end. */
  get filterLeft(): number | undefined {
    const left = this.house.systems.flatMap(({ lives }) => valueOf(lives.get('filter') ?? { mark: 'unknown' }) ?? []);
    return left.length ? Math.min(...left) : undefined;
  }

  /** By order and not by effort, so that the picture does not change over whenever one works a little harder. */
  #mostTelling(chosen: string | undefined): SystemStory {
    const about = this.findings.find(({ kind }) => kind !== 'improvement')?.system;
    const central = this.systems.filter(({ system: { inRoom } }) => !inRoom);
    const among = central.length ? central : this.systems;
    // One without parts has nothing to draw.
    const drawn = among.filter(({ system: { parts } }) => parts.size > 0);
    const called = (wanted: string | undefined) => among.find(({ system: { id } }) => id === wanted);
    return called(chosen) ?? called(about) ?? drawn.find(({ working }) => working) ?? drawn[0] ?? among[0]!;
  }

  #humidity(forecast: readonly ForecastHour[]): HumidityReading | undefined {
    const read = (places: readonly Pick<ZoneReadings, 'name' | 'humidity' | 'humidities'>[]) => places
      .flatMap(({ name, humidity, humidities }) => {
        const value = valueOf(humidity);
        return value === undefined ? [] : [{ value, room: name, past: humidities }];
      })
      .sort((a, b) => b.value - a.value);
    const thermostats = read(this.zones);
    // Thermostats on one system often pass on the same sensor, which is then no one zone's.
    const same = thermostats.every(({ value }) => value === thermostats[0]!.value);
    const thermostat = thermostats[0] && { value: thermostats[0].value, past: thermostats[0].past, ...(!same && { room: thermostats[0].room }) };
    const reading = thermostat ?? read(this.house.rooms)[0];
    if (!reading) return undefined;
    const outside = valueOf(this.house.weather.temperature);
    const temperatures = [
      ...(outside === undefined ? [] : [outside]),
      ...forecast.filter(({ at }) => at > this.now && at < this.now + 24 * HOUR).map(({ temperature }) => temperature),
    ];
    const coldest = temperatures.length ? Math.min(...temperatures) : undefined;
    const band = new HumidityBand(coldest, this.house.temperatureUnit);
    return { ...reading, band, dampness: band.judge(reading.value), ...(coldest !== undefined && { coldest }) };
  }
}
