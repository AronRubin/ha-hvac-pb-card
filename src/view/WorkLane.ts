import { nothing, svg, type SVGTemplateResult } from 'lit';
import { HOUR, SPAN, type Call, type Run, type Runs, type Step } from '../analysis/Runs.ts';
import type { HourAhead } from '../analysis/WeekLine.ts';
import { smooth, type Point, type TimeAxis } from './TimeAxis.ts';

/** Height of a block that says it runs but not how hard, as a share of the lane. It is drawn paler too. */
const UNSAID = 0.6;

export const HUE: Record<Call, string> = { heat: 'var(--heat)', cool: 'var(--cool)', fan: 'var(--quiet)' };

/** Heat leans one way, cool the other, and fan lies level. */
const LINES = svg`<defs>${([['heat', 45], ['cool', -45], ['fan', 90]] as const).map(([call, turn]) => svg`
  <pattern id="lines-${call}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})"><path d="M1 0V5" stroke="var(--card)" stroke-width="1.6" /></pattern>`)}</defs>`;

/** What a block's height says: how hard the source worked, or for a call for fan alone, how fast the fan turned. */
export const workOf = (call: Call, step: Pick<Step, 'effort' | 'flow'>): number | undefined => (call === 'fan' ? step.flow : step.effort);

/** The runs of one system as blocks, and the work expected of it as one soft shape. Each system has a lane of its own. */
export class WorkLane {
  readonly #runs: Runs;
  readonly #ahead: readonly HourAhead[];
  readonly #axis: TimeAxis;
  readonly #now: number;
  readonly #top: number;
  readonly #height: number;
  readonly #patterns: boolean;

  constructor(runs: Runs, ahead: readonly HourAhead[], axis: TimeAxis, now: number, top: number, height: number, patterns: boolean) {
    this.#runs = runs;
    this.#ahead = ahead;
    this.#axis = axis;
    this.#now = now;
    this.#top = top;
    this.#height = height;
    this.#patterns = patterns;
  }

  get floor(): number {
    return this.#top + this.#height;
  }

  render(ready: boolean): SVGTemplateResult {
    const { left, right } = this.#axis;
    return svg`
      ${this.#patterns ? LINES : nothing}
      <path d="M${left} ${this.#top + 0.5}H${right}" stroke="var(--quiet)" stroke-dasharray="1 5" stroke-linecap="round" opacity=".7" />
      ${(['heat', 'cool'] as const).map((call) => this.#expected(call))}
      ${ready ? this.#runs.silences.map((silence) => this.#silence(silence)) : nothing}
      ${ready ? this.#runs.runs.map((run) => this.#blocks(run)) : nothing}
      <path d="M${left} ${this.floor + 0.5}H${right}" stroke="var(--quiet)" opacity=".7" />`;
  }

  #tall(work: number): number {
    return Math.max(3, Math.min(1, work) * this.#height);
  }

  #blocks({ call, steps, to }: Run): SVGTemplateResult[] {
    // The fan's short run-on belongs to the run, so the last working step is drawn to the end.
    const working = steps.filter(({ kind }) => kind === 'working');
    return working.map((step, n) => {
      const from = this.#axis.x(step.from);
      const width = Math.max(2.5, this.#axis.x(n === working.length - 1 ? to : step.to) - from - 0.6);
      const work = workOf(call, step);
      const height = this.#tall(work ?? UNSAID);
      const round = Math.min(3, width / 2);
      const shape = `M${from} ${this.floor}V${this.floor - height + round}q0 ${-round} ${round} ${-round}h${width - 2 * round}q${round} 0 ${round} ${round}V${this.floor}Z`;
      return svg`<path class="run" d=${shape}
        fill=${HUE[call]} fill-opacity=${work === undefined ? 0.45 : 1} stroke=${work === undefined ? HUE[call] : 'none'} />${this.#patterns ? svg`<path d=${shape} fill="url(#lines-${call})" />` : nothing}`;
    });
  }

  /** The work of each hour spread over that hour, because nobody can say in which minutes it will run. */
  #expected(call: 'heat' | 'cool'): SVGTemplateResult | typeof nothing {
    if (!this.#ahead.some((hour) => hour.call === call)) return nothing;
    const end = this.#now + SPAN;
    const hours = this.#ahead.map((hour): Point => [
      Math.max(this.#now, hour.at) + HOUR / 2,
      hour.call === call ? hour.share * (hour.effort ?? UNSAID) : 0,
    ]);
    const points = smooth(hours, 1).filter(([at]) => at > this.#now && at < end);
    if (!points.length) return nothing;
    const shape: Point[] = [[this.#now, points[0]![1]], ...points, [end, points.at(-1)![1]]];
    const line = this.#axis.path(shape, (work) => this.floor - (work > 0.005 ? this.#tall(work) : 0));
    return svg`<path d="${line}V${this.floor}H${this.#axis.x(this.#now)}Z" fill=${HUE[call]} opacity=".2" />
      <path d=${line} fill="none" stroke=${HUE[call]} stroke-width="1.8" stroke-dasharray="4 4" />`;
  }

  /** A stretch nothing is known about must not look like rest. */
  #silence({ from, to }: { from: number; to: number }): SVGTemplateResult | typeof nothing {
    const width = this.#axis.x(to) - this.#axis.x(from);
    if (width < 2) return nothing;
    return svg`<rect class="silence" x=${this.#axis.x(from) + 0.5} y=${this.#top + 6} width=${width - 1} height=${this.#height - 6} fill="none" stroke="var(--quiet)" stroke-dasharray="2 3" />
      ${width > 26 ? svg`<text class="quiet" x=${this.#axis.x(from) + width / 2} y=${this.floor - this.#height / 2 + 7} font-size="14" text-anchor="middle">?</text>` : nothing}`;
  }
}
