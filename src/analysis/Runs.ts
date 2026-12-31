import type { SystemReadings } from '../model/House.ts';
import { Series, type Stretch } from '../model/Series.ts';
import type { ZoneReadings, Activity } from '../model/ZoneReadings.ts';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

/** How far back and ahead the chart and the trends look. */
export const SPAN = 12 * HOUR;

/** The kinds of call the 24 h chart shows. */
export type Call = 'heat' | 'cool' | 'fan';

/** Work level in three steps, which is as many shades as stay easy to tell apart. */
export type Stage = 0 | 1 | 2;

export const stageOf = (effort: number): Stage => (effort > 0.85 ? 2 : effort > 0.5 ? 1 : 0);

export interface Step {
  from: number;
  to: number;
  kind: 'working' | 'run-on';
  /** Share of the source's maximum. Left out when not reported. */
  effort?: number;
  /** Share of the fan's maximum. Left out when not reported. */
  flow?: number;
}

/** One stretch of a system answering one kind of call (docs/adr/0002). */
export interface Run {
  call: Call;
  from: number;
  to: number;
  steps: Step[];
}

/** The zones that called for a kind of run at a moment, of those that share the equipment. */
export function callersAt({ zones }: SystemReadings, call: Call, at: number): ZoneReadings[] {
  return zones.filter(({ activities }) => callOf(activities.at(at)) === call);
}

/** A gap this short, with the same call on both sides, is lost data and not a pause. */
const BRIDGED_GAP = 30 * MINUTE;
/** Some equipment reports itself idle for a moment when it comes back from a gap. */
const FALSE_IDLE = 5 * MINUTE;
/** The fan emptying the heat exchanger or coil after a call. Longer than this is a call for fan. */
const RUN_ON = 10 * MINUTE;
const SHORTEST_STEP = 3 * MINUTE;
/** Below this share of its maximum the fan counts as still. */
const MOVING = 0.05;

type Doing = Call | 'none';

/** Every run of one system between two moments, and the stretches nothing is known about. */
export class Runs {
  readonly runs: readonly Run[];
  readonly silences: readonly { from: number; to: number }[];

  constructor(system: SystemReadings, from: number, to: number) {
    const doing = joinRunOn(joinGaps(whatItDoes(system).stretches(from, to)));
    this.silences = doing.filter(({ value }) => value === undefined).map((s) => ({ from: s.from, to: s.to }));
    this.runs = doing
      .filter((s): s is Joined & { value: Call } => s.value !== undefined && s.value !== 'none')
      .map(({ from: start, to: end, value, workedUntil }) => ({
        call: value,
        from: start,
        to: end,
        steps: stepsOf(system, value, start, workedUntil ?? end, end),
      }));
  }

  /** The runs of one kind, or of heating and cooling when no kind is named. */
  of(call?: Call): Run[] {
    return this.runs.filter((run) => (call ? run.call === call : run.call !== 'fan'));
  }

  static duration(runs: readonly Run[]): number {
    return runs.reduce((sum, { from, to }) => sum + to - from, 0);
  }
}

interface Joined extends Stretch<Doing> {
  /** Where the call ended, when a run-on follows it. */
  workedUntil?: number;
}

function callOf(activity: Activity | undefined): Call | undefined {
  if (activity === 'heating' || activity === 'defrosting') return 'heat';
  return activity === 'cooling' ? 'cool' : activity === 'fan' ? 'fan' : undefined;
}

function whatItDoes({ activities, airflows, maxAirflow }: SystemReadings): Series<Doing> {
  return activities.with(airflows, (activity, airflow): Doing | undefined => {
    if (activity === undefined) return undefined;
    // A thermostat may call itself idle while its fan is set to stay on. Airflow is measured, so it counts.
    return callOf(activity) ?? (maxAirflow && airflow !== undefined && airflow > maxAirflow * MOVING ? 'fan' : 'none');
  });
}

/** A short gap in the data does not end a run. */
function joinGaps(stretches: Stretch<Doing>[]): Joined[] {
  const result: Joined[] = [];
  for (const stretch of stretches) {
    result.push({ ...stretch });
    if (stretch.value === undefined) continue;
    let known = 0;
    let gap = false;
    for (let i = result.length - 2; i >= 0; i--) {
      const before = result[i]!;
      if (before.value === stretch.value) {
        if (gap && (stretch.value === 'none' || known <= FALSE_IDLE)) {
          before.to = stretch.to;
          result.length = i + 1;
        }
        break;
      }
      if (before.value === undefined) gap = true;
      else known += before.to - before.from;
      if (stretch.from - before.from > BRIDGED_GAP) break;
    }
  }
  return result;
}

function joinRunOn(stretches: Joined[]): Joined[] {
  const result: Joined[] = [];
  for (const stretch of stretches) {
    const before = result.at(-1);
    const follows = before && (before.value === 'heat' || before.value === 'cool') && !before.workedUntil;
    if (follows && stretch.value === 'fan' && stretch.to - stretch.from <= RUN_ON) {
      before.workedUntil = before.to;
      before.to = stretch.to;
    } else result.push({ ...stretch });
  }
  return result;
}

function stepsOf(system: SystemReadings, call: Call, from: number, workedUntil: number, to: number): Step[] {
  const { airflows, maxAirflow } = system;
  const efforts = call === 'fan' ? new Series<number>([]) : system.efforts[call];
  const flowOf = (start: number, end: number) => {
    const flow = maxAirflow ? Series.median(airflows, start, end) : undefined;
    return flow === undefined ? {} : { flow: Math.min(1, flow / maxAirflow!) };
  };
  const stages: Stretch<Stage>[] = [];
  for (const stretch of efforts.map(stageOf).stretches(from, workedUntil)) {
    const last = stages.at(-1);
    if (last && (stretch.value === undefined || stretch.to - stretch.from < SHORTEST_STEP)) last.to = stretch.to;
    else if (last && (last.value === stretch.value || last.to - last.from < SHORTEST_STEP)) {
      last.to = stretch.to;
      last.value = stretch.value;
    } else stages.push({ ...stretch });
  }
  const steps: Step[] = stages.map((s) => {
    const effort = Series.average(efforts, s.from, s.to)?.value;
    return { from: s.from, to: s.to, kind: 'working', ...(effort !== undefined && { effort }), ...flowOf(s.from, s.to) };
  });
  if (to > workedUntil) steps.push({ from: workedUntil, to, kind: 'run-on', ...flowOf(workedUntil, to) });
  return steps;
}
