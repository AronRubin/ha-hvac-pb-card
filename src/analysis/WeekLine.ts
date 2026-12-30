import type { ForecastHour, SystemReadings } from '../model/House.ts';
import { Series } from '../model/Series.ts';
import { HOUR, Runs, type Call } from './Runs.ts';

export type Verdict = 'usual' | 'more' | 'less' | 'colder than seen' | 'hotter than seen';

/** One hour ahead, as the past week suggests it will go. */
export interface HourAhead {
  at: number;
  temperature: number;
  call?: 'heat' | 'cool';
  /** Share of the hour it should run. */
  share: number;
  effort?: number;
  flow?: number;
}

interface Block {
  temperature: number;
  work: number;
}

interface Line {
  base: number;
  slope: number;
  /** One standard deviation of the blocks around the line. */
  scatter: number;
  coldest: number;
  hottest: number;
}

const BLOCK = 6 * HOUR;
const BLOCKS = 28;
const FEWEST_BLOCKS = 6;

/**
 * A simple rule standing in for a Baseline: how hard the system worked over the past week at each outdoor
 * temperature, in blocks of six hours, as a straight line. Single hours are far too uneven to judge.
 * The companion integration will replace it with something that remembers longer.
 */
export class WeekLine {
  /** Work now and per block: share of the source's maximum, averaged over running and resting. */
  readonly #lines: Partial<Record<'heat' | 'cool', Line>> = {};
  readonly #latest: Partial<Record<'heat' | 'cool', Block>> = {};
  readonly #typical: Partial<Record<'heat' | 'cool', { effort?: number; flow?: number }>> = {};

  constructor(system: SystemReadings, outdoor: Series<number>, now: number) {
    const start = now - BLOCK * BLOCKS;
    const runs = new Runs(system, start, now);
    for (const call of ['heat', 'cool'] as const) {
      const blocks = Array.from({ length: BLOCKS }, (_, i) =>
        blockAt(system, runs, call, outdoor, now - (i + 1) * BLOCK, now - i * BLOCK),
      );
      if (blocks[0]) this.#latest[call] = blocks[0];
      const line = fit(blocks.slice(1).filter((b) => b !== undefined && b.work > 0.02) as Block[], call, system);
      if (line) this.#lines[call] = line;
      this.#typical[call] = typical(runs, call);
    }
  }

  /** Expected work at an outdoor temperature. Undefined until enough has been seen. */
  expected(call: 'heat' | 'cool', temperature: number): number | undefined {
    const line = this.#lines[call];
    return line && Math.max(0, Math.min(1, line.base + line.slope * temperature));
  }

  /** How the last six hours compare with the week, or undefined when it can't be said. */
  verdict(call: 'heat' | 'cool'): Verdict | undefined {
    const line = this.#lines[call];
    const latest = this.#latest[call];
    if (!line || !latest) return undefined;
    const margin = (line.hottest - line.coldest) * 0.15;
    if (call === 'heat' && latest.temperature < line.coldest - margin) return 'colder than seen';
    if (call === 'cool' && latest.temperature > line.hottest + margin) return 'hotter than seen';
    const expected = this.expected(call, latest.temperature)!;
    const allowed = Math.max(2 * line.scatter, 0.25 * expected, 0.05);
    const difference = latest.work - expected;
    return Math.abs(difference) <= allowed ? 'usual' : difference > 0 ? 'more' : 'less';
  }

  ahead(forecast: readonly ForecastHour[]): HourAhead[] {
    return forecast.map(({ at, temperature }) => {
      const heat = this.expected('heat', temperature) ?? 0;
      const cool = this.expected('cool', temperature) ?? 0;
      const [call, work] = heat >= cool ? (['heat', heat] as const) : (['cool', cool] as const);
      if (work < 0.02) return { at, temperature, share: 0 };
      const { effort: usual, flow } = this.#typical[call] ?? {};
      const effort = usual === undefined ? undefined : Math.max(usual, work);
      return {
        at,
        temperature,
        call,
        share: Math.min(1, work / (effort ?? 1)),
        ...(effort !== undefined && { effort }),
        ...(flow !== undefined && { flow: Math.min(1, flow * (usual ? effort! / usual : 1)) }),
      };
    });
  }

  /** Whether anything was learned about heating or cooling. */
  get knows(): boolean {
    return Object.keys(this.#lines).length > 0;
  }
}

function blockAt(
  system: SystemReadings,
  { runs, silences }: Runs,
  call: 'heat' | 'cool',
  outdoor: Series<number>,
  from: number,
  to: number,
): Block | undefined {
  const temperature = Series.average(outdoor, from, to);
  const overlap = (s: { from: number; to: number }) => Math.max(0, Math.min(to, s.to) - Math.max(from, s.from));
  const silent = silences.reduce((sum, s) => sum + overlap(s), 0);
  if (!temperature || temperature.known < 0.5 || silent > (to - from) * 0.2) return undefined;
  const measured = system.efforts[call].points.some(({ value }) => value !== undefined);
  let work = 0;
  for (const run of runs) {
    if (run.call !== call) continue;
    for (const step of run.steps) if (step.kind === 'working') work += overlap(step) * (measured ? (step.effort ?? 0) : 1);
  }
  return { temperature: temperature.value, work: work / (to - from - silent) };
}

function fit(blocks: Block[], call: 'heat' | 'cool', { zones }: SystemReadings): Line | undefined {
  if (blocks.length < FEWEST_BLOCKS) return undefined;
  const mean = (pick: (b: Block) => number) => blocks.reduce((sum, b) => sum + pick(b), 0) / blocks.length;
  const meanTemperature = mean((b) => b.temperature);
  const meanWork = mean((b) => b.work);
  const spread = mean((b) => (b.temperature - meanTemperature) ** 2);
  const target = zones[0]!.target;
  const degree = target.mark !== 'unknown' && target.unit === '°C' ? 5 / 9 : 1;
  // Without a few degrees of weather there is no line, only a cloud.
  if (Math.sqrt(spread) < 2 * degree) return undefined;
  const slope = mean((b) => (b.temperature - meanTemperature) * (b.work - meanWork)) / spread;
  if (call === 'heat' ? slope >= 0 : slope <= 0) return undefined;
  const base = meanWork - slope * meanTemperature;
  const temperatures = blocks.map((b) => b.temperature);
  return {
    base,
    slope,
    scatter: Math.sqrt(mean((b) => (b.work - base - slope * b.temperature) ** 2)),
    coldest: Math.min(...temperatures),
    hottest: Math.max(...temperatures),
  };
}

/** What a running system usually does: its middle effort and airflow. */
function typical({ runs }: Runs, call: Call): { effort?: number; flow?: number } {
  const steps = runs.filter((run) => run.call === call).flatMap((run) => run.steps).filter(({ kind }) => kind === 'working');
  const middle = (pick: 'effort' | 'flow') => {
    const known = steps.filter((step) => step[pick] !== undefined).sort((a, b) => a[pick]! - b[pick]!);
    let half = known.reduce((sum, { from, to }) => sum + to - from, 0) / 2;
    return known.find(({ from, to }) => (half -= to - from) <= 0)?.[pick];
  };
  const effort = middle('effort');
  const flow = middle('flow');
  return { ...(effort !== undefined && { effort }), ...(flow !== undefined && { flow }) };
}
