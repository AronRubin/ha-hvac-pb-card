import { activityOf, FirstRead } from '../FirstRead.ts';
import type { Formats } from '../Formats.ts';
import type { ForecastHour, House, SystemReadings } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import { Series } from '../model/Series.ts';
import { gapTo } from '../model/ZoneReadings.ts';
import { AirLevels } from './AirLevels.ts';
import { Comfort } from './Comfort.ts';
import { findingsOf, type Finding } from './Findings.ts';
import { HumidityBand, type Dampness } from './HumidityBand.ts';
import { partsOf, type PartStatus } from './PartStatus.ts';
import { HOUR, MINUTE, Runs, SPAN } from './Runs.ts';
import type { HourAhead, WeekLine } from './WeekLine.ts';

export type Section = 'chart' | 'comfort' | 'humidity' | 'air';

/** A stretch during which one target was held, or will be until the schedule changes it. */
export interface Held {
  from: number;
  to: number;
  low: number;
  high: number;
}

/** Expected work this near the maximum always matters. */
const NEAR_MAXIMUM = 0.85;
/** Otherwise it must be at least this much, and this many times the work expected now. */
const HARD_WORK = 0.5;
const TIMES_NOW = 1.5;
const MOST_OPEN = 2;

/** Everything the card says about one moment. Themes and rows draw it; none of them work anything out. */
export class Story {
  readonly house: House;
  readonly now: number;
  readonly formats: Formats;
  readonly system: SystemReadings;
  /** The last 24 hours. */
  readonly day: Runs;
  /** The 12 hours the chart shows. */
  readonly runs: Runs;
  readonly ahead: HourAhead[];
  readonly aheadMatters: boolean;
  readonly comfort: Comfort;
  readonly air: AirLevels;
  readonly humidity?: { value: number; room?: string; band: HumidityBand; dampness: Dampness; coldest?: number };
  readonly findings: Finding[];
  readonly firstRead: FirstRead;
  readonly parts: PartStatus[];
  /** What opens by itself, most pressing first. */
  readonly comesForward: ReadonlySet<Section>;

  constructor(house: House, forecast: readonly ForecastHour[], line: WeekLine | undefined, now: number, formats: Formats) {
    this.house = house;
    this.now = now;
    this.formats = formats;
    this.system = house.systems[0]!;
    this.day = new Runs(this.system, now - 24 * HOUR, now);
    this.runs = new Runs(this.system, now - SPAN, now);
    const next = forecast.filter(({ at }) => at > now - HOUR && at < now + SPAN);
    // Equipment that has shut itself off won't follow the weather, so nothing is expected of it.
    const stopped = this.system.faults.some(({ present }) => valueOf(present));
    this.ahead = (!stopped && line?.ahead(next)) || next.map(({ at, temperature }) => ({ at, temperature, share: 0 }));
    this.aheadMatters = this.#aheadMatters(line);
    this.comfort = new Comfort(house);
    this.air = new AirLevels(house, now);
    const humidity = this.#humidity(forecast);
    if (humidity) this.humidity = humidity;
    this.findings = findingsOf(house, this.air, now, formats).slice(0, MOST_OPEN);
    this.firstRead = new FirstRead(house, line, this.air, this.findings, formats, this.#justEnded());
    this.parts = partsOf(this.system, this.activity, this.findings, formats);

    const sections: Section[] = [];
    if (this.air.urgent) sections.push('air');
    if (this.comfort.comesForward) sections.push('comfort');
    if (this.aheadMatters) sections.push('chart');
    this.comesForward = new Set(sections.slice(0, MOST_OPEN - this.findings.length));
  }

  get activity() {
    return activityOf(this.system);
  }

  /** The coldest hour of the next twelve, when heating is what lies ahead, or the hottest when cooling is. */
  get turningPoint(): HourAhead | undefined {
    const direction = this.ahead.some(({ call }) => call === 'cool') ? -1 : 1;
    return this.ahead.toSorted((a, b) => direction * (a.temperature - b.temperature))[0];
  }

  /** When the house should reach its target, from how fast it has moved since the run began. */
  get reachesTarget(): { at: number; target: number } | undefined {
    const zone = this.system.zones[0]!;
    const [temperature, target] = [valueOf(zone.temperature), valueOf(zone.target)];
    const run = this.runs.runs.at(-1);
    if (temperature === undefined || !target || !run || run.to < this.now || run.call === 'fan') return undefined;
    const gap = gapTo(target, temperature);
    const start = zone.temperatures.at(run.from);
    if (!gap || start === undefined || this.now - run.from < 20 * MINUTE) return undefined;
    const perHour = ((temperature - start) * HOUR) / (this.now - run.from);
    // Whole degrees are coarse: less than one of them says nothing about speed.
    if (Math.abs(temperature - start) < 0.9 || Math.sign(perHour) === Math.sign(gap)) return undefined;
    const at = this.now + (Math.abs(gap) / Math.abs(perHour)) * HOUR;
    if (at > this.now + 12 * HOUR) return undefined;
    const half = 30 * MINUTE;
    return { at: Math.ceil(at / half) * half, target: gap < 0 ? target.low : target.high };
  }

  /** How long the system should run in the next 12 hours, and at what. Undefined without a week to go by. */
  get expected(): { call: 'heat' | 'cool'; duration: number } | undefined {
    const { now } = this;
    const total = { heat: 0, cool: 0 };
    for (const { at, call, share } of this.ahead)
      if (call) total[call] += share * Math.max(0, Math.min(now + SPAN, at + HOUR) - Math.max(now, at));
    if (!this.ahead.some(({ call }) => call)) return undefined;
    const call = total.heat >= total.cool ? 'heat' : 'cool';
    return { call, duration: total[call] };
  }

  /** What the thermostat held over the last 12 hours and holds until its next change. */
  get held(): Held[] {
    const { now } = this;
    const zone = this.system.zones[0]!;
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

  /** House volumes of air through the filter in the last 24 hours. Needs the volume and a full day of airflow. */
  get filterPasses(): number | undefined {
    const { volume } = this.house;
    const flow = Series.average(this.system.airflows, this.now - 24 * HOUR, this.now);
    if (!volume || !flow || flow.known < 0.9 || this.system.airflow.mark === 'unknown') return undefined;
    const minutes = MINUTES_PER_UNIT[this.system.airflow.unit ?? ''];
    return minutes && (flow.value * minutes) / volume;
  }

  /** The call whose fan is still running on. */
  #justEnded(): 'heating' | 'cooling' | undefined {
    const run = this.runs.runs.at(-1);
    if (!run || run.to < this.now || run.steps.at(-1)?.kind !== 'run-on') return undefined;
    return run.call === 'heat' ? 'heating' : 'cooling';
  }

  #aheadMatters(line: WeekLine | undefined): boolean {
    const outside = valueOf(this.house.weather.temperature);
    const hardest = this.ahead.toSorted((a, b) => b.share * (b.effort ?? 1) - a.share * (a.effort ?? 1))[0];
    if (!line || outside === undefined || !hardest?.call) return false;
    const work = hardest.share * (hardest.effort ?? 1);
    return work >= NEAR_MAXIMUM || (work >= HARD_WORK && work >= TIMES_NOW * (line.expected(hardest.call, outside) ?? 0));
  }

  #humidity(forecast: readonly ForecastHour[]): Story['humidity'] {
    const rooms = this.house.rooms.flatMap(({ name, humidity }) => {
      const value = valueOf(humidity);
      return value === undefined ? [] : [{ value, room: name }];
    });
    const thermostat = valueOf(this.system.zones[0]!.humidity);
    const reading = thermostat !== undefined ? { value: thermostat } : rooms.sort((a, b) => b.value - a.value)[0];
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

/** Minutes in a day times what one unit of airflow moves per minute, in the matching unit of volume. */
const MINUTES_PER_UNIT: Record<string, number | undefined> = {
  'ft³/min': 1440,
  'm³/h': 24,
  'm³/min': 1440,
  'L/s': 86.4,
  'L/min': 1.44,
};
