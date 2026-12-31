import { activityOf } from '../FirstRead.ts';
import type { ForecastHour, SystemReadings } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import { Series } from '../model/Series.ts';
import { CUBIC_FOOT } from '../model/Typical.ts';
import { gapTo, type Activity, type ZoneReadings } from '../model/ZoneReadings.ts';
import { HOUR, MINUTE, Runs, SPAN } from './Runs.ts';
import type { HourAhead, WeekLine } from './WeekLine.ts';

/** Expected work this near the maximum always matters. */
const NEAR_MAXIMUM = 0.85;
/** Otherwise it must be at least this much, and this many times the work expected now. */
const HARD_WORK = 0.5;
const TIMES_NOW = 1.5;

/** What one system did, does and is expected to do. */
export class SystemStory {
  readonly system: SystemReadings;
  readonly now: number;
  /** Undefined until a week has been read. */
  readonly line: WeekLine | undefined;
  /** The 12 hours the chart shows. */
  readonly runs: Runs;
  readonly ahead: HourAhead[];
  readonly activity: Activity | undefined;

  constructor(system: SystemReadings, next: readonly ForecastHour[], line: WeekLine | undefined, now: number) {
    this.system = system;
    this.now = now;
    this.line = line;
    this.runs = new Runs(system, now - SPAN, now);
    this.activity = activityOf(system);
    // Equipment that has shut itself off won't follow the weather, so nothing is expected of it.
    this.ahead = (!this.stopped && line?.ahead(next)) || next.map(({ at, temperature }) => ({ at, temperature, share: 0 }));
  }

  /** Whether it reports a fault. */
  get stopped(): boolean {
    return this.system.faults.some(({ present }) => valueOf(present));
  }

  /** Whether it moves heat or water out of the air right now. */
  get working(): boolean {
    return this.activity !== undefined && !['fan', 'resting', 'off'].includes(this.activity);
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

  /** The call whose fan is still running on. */
  get justEnded(): 'heating' | 'cooling' | undefined {
    const run = this.runs.runs.at(-1);
    if (!run || run.to < this.now || run.steps.at(-1)?.kind !== 'run-on') return undefined;
    return run.call === 'heat' ? 'heating' : 'cooling';
  }

  /** When a zone should reach its target, from how fast it has moved since the run began. */
  get reachesTarget(): { at: number; target: number; zone: ZoneReadings } | undefined {
    return this.system.zones.map((zone) => this.#reaches(zone)).find((reached) => reached !== undefined);
  }

  /** Whether the hours ahead are worth bringing forward. */
  aheadMatters(outside: number | undefined): boolean {
    const hardest = this.ahead.toSorted((a, b) => b.share * (b.effort ?? 1) - a.share * (a.effort ?? 1))[0];
    if (!this.line || outside === undefined || !hardest?.call) return false;
    const work = hardest.share * (hardest.effort ?? 1);
    return work >= NEAR_MAXIMUM || (work >= HARD_WORK && work >= TIMES_NOW * (this.line.expected(hardest.call, outside) ?? 0));
  }

  /** Air through the fan in the last 24 hours, in m³. Needs a full day of airflow. */
  get airInADay(): number | undefined {
    const { airflow, airflows } = this.system;
    const flow = Series.average(airflows, this.now - 24 * HOUR, this.now);
    if (!flow || flow.known < 0.9 || airflow.mark === 'unknown') return undefined;
    const inADay = A_DAY_OF[airflow.unit ?? ''];
    return inADay && flow.value * inADay;
  }

  #reaches(zone: ZoneReadings): { at: number; target: number; zone: ZoneReadings } | undefined {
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
    return { at: Math.ceil(at / half) * half, target: gap < 0 ? target.low : target.high, zone };
  }
}

/** What one unit of airflow moves in a day, in m³. */
const A_DAY_OF: Record<string, number | undefined> = {
  'ft³/min': 1440 * CUBIC_FOOT,
  'm³/h': 24,
  'm³/min': 1440,
  'L/s': 86.4,
  'L/min': 1.44,
};
