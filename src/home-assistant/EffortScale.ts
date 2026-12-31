import type { SourceConfig, Speeds } from '../HvacCardConfig.ts';
import type { Levels } from '../model/House.ts';
import { stageIn } from './ThermostatAttributes.ts';

type Moment = { state: string; attributes: Record<string, unknown> };

/** What one moment says about how hard a source works. "Low" says that there is more, the number of a stage doesn't. */
type Saying = { share: number } | { stage: number } | 'low' | 'high' | undefined;

const MOST_STAGES = 5;
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth'];

/**
 * How a source tells how hard it works. Makers differ: percent (a variable Carrier, Trane), a word or number for the
 * stage (a two-stage Carrier, Venstar), an amount such as Hz or W that means nothing without its maximum (Daikin, a
 * power meter), or a list of stages on the thermostat (ecobee). "On" and "off" say nothing about how hard.
 */
export class EffortScale {
  readonly levels: Levels;
  /** As the owner said, or two once a stage below another was seen. */
  readonly speeds: Speeds | undefined;
  /** Set when a stage between the first and the highest is only a guess at a share. */
  readonly guesses: boolean;
  readonly #source: SourceConfig;
  readonly #call: 'heating' | 'heat pump' | 'cooling';
  readonly #unit: unknown;
  /** Whether bare numbers are stages. As percent they would all be next to nothing. */
  readonly #counts: boolean;
  /** The amount that counts as full. */
  readonly #most: number | undefined;
  /** The stage that counts as full. With only a first stage ever seen, nothing says whether there is a second. */
  readonly #top: number | undefined;

  /** `moments` are those in which the source answered a call, so that a sensor for heating and cooling is not mixed up. */
  constructor(source: SourceConfig, when: 'heating' | 'cooling', unit: unknown, moments: readonly Moment[]) {
    const { effort, speeds, max_effort: most, effort_when_unreported: unreported } = source;
    this.#source = source;
    this.#call = when === 'heating' && source.type === 'heat_pump' ? 'heat pump' : when;
    this.#unit = unit;
    if (this.#isAmount && most) this.#most = Math.max(most, seenTwice(moments.map(({ state }) => numberOf(state) ?? 0)));
    this.#counts = unit === undefined && moments.map(({ state }) => numberOf(state)).every((n) => n === undefined || (Number.isInteger(n) && n <= MOST_STAGES));
    const said = moments.map((moment) => this.#saying(moment));
    const highest = Math.max(0, ...said.map((s) => (typeof s === 'object' && 'stage' in s ? s.stage : 0)));
    if (speeds !== 'one' && highest) this.#top = highest >= (speeds === 'many' ? 3 : 2) ? highest : speeds === 'two' ? 2 : undefined;
    this.speeds = speeds ?? (this.#top !== undefined || said.includes('low') ? 'two' : undefined);
    this.guesses = this.#top !== undefined && this.#top > 2;
    const measures = effort !== undefined && (unit === '%' || this.#most !== undefined || said.some((s) => typeof s === 'object' && 'share' in s));
    const names = this.#top !== undefined || (this.speeds !== undefined && (said.includes('low') || said.includes('high')));
    this.levels = this.speeds === 'one' ? 'none' : measures || this.guesses ? 'amount' : names ? 'stages' : unreported !== undefined ? 'amount' : 'none';
  }

  /** The share of its maximum, or nothing when the source doesn't say or runs below its highest of two stages. */
  shareIn(moment: Moment): number | undefined {
    const said = this.#saying(moment);
    if (said === 'high') return 1;
    if (said === undefined || said === 'low') return undefined;
    if ('share' in said) return said.share > 0 ? Math.min(1, said.share) : undefined;
    if (this.#top === undefined || said.stage < 1) return undefined;
    return said.stage >= this.#top ? 1 : this.guesses ? said.stage / this.#top : undefined;
  }

  /** Whether the source runs at all, which a home with several needs to know. */
  runsIn(moment: Moment): boolean | undefined {
    const said = this.#saying(moment);
    if (typeof said === 'object') return 'stage' in said ? said.stage > 0 : said.share > (this.#isAmount ? STANDBY : 0);
    if (said) return true;
    if (!this.#source.effort || numberOf(moment.state) !== undefined || SILENT.has(moment.state)) return undefined;
    return !RESTING.has(moment.state.toLowerCase());
  }

  /** Percent is a share already, and a bare number is a stage or a percent. Any other unit needs a maximum. */
  get #isAmount(): boolean {
    return typeof this.#unit === 'string' && this.#unit !== '' && this.#unit !== '%';
  }

  #saying({ state, attributes }: Moment): Saying {
    if (!this.#source.effort) {
      const stage = stageIn(attributes, this.#call);
      return stage === undefined ? undefined : { stage };
    }
    const number = numberOf(state);
    if (number === undefined) return stageNamed(state);
    if (this.#isAmount) return this.#most === undefined ? undefined : { share: number / this.#most };
    return this.#counts ? { stage: number } : { share: number / 100 };
  }
}

const SILENT: ReadonlySet<string> = new Set(['', 'unknown', 'unavailable']);
const RESTING: ReadonlySet<string> = new Set(['off', 'idle', 'none', 'standby', 'inactive']);
/** A compressor that rests still draws a little power. */
const STANDBY = 0.05;

/** "low", "high", "Stage 2" or "first_stage". */
function stageNamed(state: string): Saying {
  const words = state.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (words.includes('low')) return 'low';
  if (words.includes('high')) return 'high';
  if (!words.includes('stage')) return undefined;
  const stage = words.map((word) => Number(word) || ORDINAL.indexOf(word) + 1).find((n) => n > 0);
  return stage === undefined ? undefined : { stage };
}

export const numberOf = (state: string): number | undefined => {
  const value = state.trim() === '' ? Number.NaN : Number(state);
  return Number.isFinite(value) ? value : undefined;
};

/** The highest value that was reached more than once, so that one false reading does not set a scale. */
export const seenTwice = (values: readonly number[]): number => {
  let [first, second] = [0, 0];
  for (const value of values) {
    if (value > first) [first, second] = [value, first];
    else if (value > second) second = value;
  }
  return second;
};
