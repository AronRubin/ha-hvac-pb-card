import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import { HOUR, MINUTE, Runs, stageOf, type Call, type Run, type Step } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import { airflowUnit, valueOf } from '../model/Reading.ts';
import { gapTo } from '../model/ZoneReadings.ts';
import { icon, type IconName } from './icons.ts';

export interface DayChartOptions {
  /** Width of the card's content, in pixels. The chart is drawn at its real size so its text never shrinks. */
  width: number;
  large: boolean;
  /** History has arrived. Until then the chart must not look like a day without runs. */
  ready: boolean;
  /** The moment being read out, in milliseconds. */
  reading?: number;
  onResize: () => void;
  onRead: (at: number | undefined) => void;
}

const SIDE = 14;
const SPAN = 12 * HOUR;
/** Height of a block whose airflow is not reported, as a share of the lane. */
const PLAIN_HEIGHT = 0.6;
const CALL_ICON: Record<Call, IconName> = { heat: 'flame', cool: 'snow', fan: 'fan' };

/**
 * Twelve hours back and twelve ahead on one time axis: the gap to target, and every run as a block.
 * A block's width is time, its height airflow, its hue the kind of call and its shade the work level.
 */
export class DayChart {
  readonly #story: Story;
  readonly #options: DayChartOptions;
  readonly #gapHeight: number;
  readonly #runTop: number;
  readonly #runHeight: number;
  readonly #floor: number;
  readonly #perHour: number;

  constructor(story: Story, options: DayChartOptions) {
    this.#story = story;
    this.#options = options;
    this.#gapHeight = options.large ? 46 : 30;
    this.#runHeight = options.large ? 92 : 56;
    this.#runTop = 8 + this.#gapHeight + 24;
    this.#floor = this.#runTop + this.#runHeight;
    this.#perHour = (options.width - 2 * SIDE) / 24;
  }

  render(): TemplateResult {
    const { large, onResize } = this.#options;
    if (!large)
      return html`<button class="chart" aria-expanded="false" aria-label="Enlarge the chart. ${this.#summary()}" @click=${onResize}>
        ${this.#drawing()}<span class="corner">${icon('more', 18)}</span>
      </button>`;
    return html`<div class="chart">
      <button class="corner" aria-expanded="true" aria-label="Shrink the chart" @click=${onResize}>${icon('less', 18)}</button>
      ${this.#readout()}
      <div class="scrub" tabindex="0" role="group" aria-label="${this.#summary()} Use the arrow keys to read a moment."
        @pointermove=${this.#point} @pointerdown=${this.#point} @pointerleave=${this.#leave} @keydown=${this.#key}>
        ${this.#drawing()}
      </div>
      ${this.#legend()}
    </div>`;
  }

  #drawing(): SVGTemplateResult {
    const { width, reading } = this.#options;
    const middle = this.#x(this.#story.now);
    const line = (x: number, attributes: { width: number; dash?: string }) =>
      svg`<line x1=${x} x2=${x} y1="4" y2=${this.#floor} stroke="var(--ink)" stroke-width=${attributes.width} stroke-dasharray=${attributes.dash ?? 'none'} />`;
    return svg`<svg width=${width} height=${this.#floor + 38} viewBox="0 0 ${width} ${this.#floor + 38}" aria-hidden="true">
      <rect x=${middle} y="4" width=${width - SIDE - middle} height=${this.#floor - 4} fill="var(--soft)" />
      ${this.#hours()}
      ${this.#gaps()}
      ${this.#story.runs.silences.map((silence) => this.#silence(silence))}
      ${this.#ahead()}
      ${this.#story.runs.runs.map((run) => this.#run(run))}
      <line x1=${SIDE} x2=${width - SIDE} y1=${this.#floor} y2=${this.#floor} stroke="var(--quiet)" />
      ${this.#labels()}
      ${line(middle, { width: 1.6 })}
      ${reading === undefined ? nothing : line(this.#x(reading), { width: 1.5, dash: '3 2' })}
    </svg>`;
  }

  /** Marks at every sixth hour of the clock, with the temperature outside then. */
  #hours(): SVGTemplateResult[] {
    const { now, formats } = this.#story;
    const { width } = this.#options;
    const marks: SVGTemplateResult[] = [];
    // Quarter hours, because some places keep a clock that is not a whole number of hours from the rest.
    for (let at = Math.ceil((now - SPAN) / (15 * MINUTE)) * 15 * MINUTE; at <= now + SPAN; at += 15 * MINUTE) {
      const minutes = formats.minutesOfDay(at);
      if (minutes % 360 !== 0) continue;
      const x = this.#x(at);
      const textAt = Math.max(28, Math.min(width - 28, x));
      const outside = this.#outsideAt(at);
      marks.push(svg`
        <line x1=${x} x2=${x} y1="8" y2=${this.#floor} stroke="var(--line)" />
        <text class="quiet" x=${textAt} y=${this.#floor + 16} font-size="12" text-anchor="middle">${formats.clock(minutes)}</text>
        ${outside === undefined ? nothing : svg`<text x=${textAt} y=${this.#floor + 32} font-size="12" text-anchor="middle">${formats.degrees(outside)}</text>`}`);
    }
    return marks;
  }

  #gaps(): SVGTemplateResult {
    const { now } = this.#story;
    const middle = 8 + this.#gapHeight / 2;
    const degree = this.#story.house.temperatureUnit === '°C' ? 5 / 9 : 1;
    // Every thermostat swings a little around its target. Only more than that is a gap.
    const stretches = this.#gapSeries().stretches(now - SPAN, now).filter(({ value }) => value && Math.abs(value) >= 0.95 * degree);
    const most = Math.max(4 * degree, ...stretches.map(({ value }) => Math.abs(value!)));
    return svg`
      ${stretches.map(({ from, to, value }) => {
        const height = (Math.abs(value!) / most) * (this.#gapHeight / 2);
        return svg`<rect x=${this.#x(from)} y=${value! > 0 ? middle - height : middle} width=${this.#x(to) - this.#x(from)} height=${height}
          fill=${value! > 0 ? 'var(--heat)' : 'var(--cool)'} />`;
      })}
      <line x1=${SIDE} x2=${this.#x(now)} y1=${middle} y2=${middle} stroke="var(--ink-2)" />`;
  }

  #gapSeries() {
    const zone = this.#story.system.zones[0]!;
    return zone.temperatures.with(zone.targets, (temperature, target) =>
      temperature === undefined || !target ? undefined : gapTo(target, temperature),
    );
  }

  #run({ call, steps, to }: Run): SVGTemplateResult[] {
    // The fan's short run-on belongs to the run, so the last working step is drawn to the end.
    const working = steps.filter(({ kind }) => kind === 'working');
    return working.map((step, n) => {
      const end = this.#x(n === working.length - 1 ? to : step.to);
      return this.#block(call, step, this.#x(step.from), Math.max(2, end - this.#x(step.from) - 0.6), false);
    });
  }

  #ahead(): SVGTemplateResult[] {
    const { ahead, now } = this.#story;
    return ahead.flatMap(({ at, call, share, effort, flow }) => {
      const from = Math.max(now, at);
      const room = this.#x(Math.min(now + SPAN, at + HOUR)) - this.#x(from) - 1.6;
      if (!call || room < 2) return [];
      const step = { ...(effort !== undefined && { effort }), ...(flow !== undefined && { flow }) };
      return [this.#block(call, step, this.#x(from) + 1, Math.max(2, room * share), true)];
    });
  }

  #block(call: Call, { effort, flow }: Pick<Step, 'effort' | 'flow'>, x: number, width: number, expected: boolean) {
    const height = Math.max(3, (flow ?? PLAIN_HEIGHT) * this.#runHeight);
    const colour = colourOf(call, effort);
    return svg`<rect x=${x} y=${this.#floor - height} width=${width} height=${height} rx=${Math.min(1.5, width / 3)} fill=${colour}
      fill-opacity=${expected ? 0.38 : 1} stroke=${expected ? colour : 'none'} />`;
  }

  #silence({ from, to }: { from: number; to: number }): SVGTemplateResult | typeof nothing {
    const width = this.#x(to) - this.#x(from);
    if (width < 2 || !this.#options.ready) return nothing;
    return svg`<rect x=${this.#x(from)} y=${this.#runTop} width=${width} height=${this.#runHeight - 1} fill="none" stroke="var(--quiet)" stroke-dasharray="2 3" />`;
  }

  #labels(): SVGTemplateResult {
    const { runs } = this.#story;
    const counted = runs.of();
    const calls = counted.length ? counted : runs.of('fan');
    const call = calls.at(-1)?.call ?? (this.#story.activity === 'cooling' ? 'cool' : 'heat');
    const known = !runs.silences.some(({ from, to }) => to - from > 11 * HOUR);
    const text = !this.#options.ready
      ? 'Reading the past…'
      : calls.length
        ? `${calls.length} ${call === 'fan' ? 'fan ' : ''}${calls.length > 1 ? 'runs' : 'run'} · ${this.#story.formats.duration(Runs.duration(calls))}`
        : known ? 'No runs' : 'No history';
    return svg`
      <g color="var(--ink-2)" transform="translate(${SIDE} 4)">${icon('thermometer', 15)}</g>
      <g color="var(--ink-2)" transform="translate(${SIDE} ${this.#runTop - 20})">${icon(CALL_ICON[call], 15)}</g>
      <text class="quiet halo" x=${SIDE + 20} y=${this.#runTop - 8} font-size="12">${text}</text>`;
  }

  #readout(): TemplateResult {
    const { story, reading } = { story: this.#story, reading: this.#options.reading };
    const { formats, now } = story;
    const at = reading ?? now;
    const future = at > now;
    const step = story.runs.runs.flatMap(({ call, steps }) => steps.map((s) => ({ call, ...s }))).find((s) => s.from <= at && at <= s.to);
    const hour = story.ahead.find((h) => h.at <= at && at < h.at + HOUR);
    const silent = story.runs.silences.some(({ from, to }) => from <= at && at <= to);
    const gap = future ? undefined : this.#gapSeries().at(at);
    const call = future ? hour?.call : step?.call;
    const doing = future
      ? hour?.call ? `${Math.round(hour.share * 60)} min of the hour` : 'resting'
      : silent ? 'unknown'
      : !step ? 'resting'
      : step.effort === undefined ? 'running' : `${Math.round(step.effort * 100)}%`;
    const airflow = future ? undefined : story.system.airflows.at(at);
    const outside = this.#outsideAt(at);
    const item = (name: IconName, text: string, label: string) =>
      html`<span class="pair"><span class="unseen">${label}</span>${icon(name, 16)}<b>${text}</b></span>`;
    return html`<div class="readout" aria-live="polite">
      <span class="quiet">${reading === undefined ? 'Now' : formats.time(Math.round(at / (5 * MINUTE)) * 5 * MINUTE)}</span>
      ${gap === undefined ? nothing : item('thermometer', gap ? formats.gap(gap) : 'on target', 'Gap to target')}
      ${item(call ? CALL_ICON[call] : 'clock', doing, 'System')}
      ${airflow === undefined ? nothing : item('fan', `${formats.number(airflow)} ${airflowUnit(story.system.airflow)}`, 'Airflow')}
      ${outside === undefined ? nothing : item('cloud', formats.degrees(outside), 'Outside')}
    </div>`;
  }

  #legend(): TemplateResult {
    const { runs, ahead } = this.#story;
    const calls = new Set<Call>([...runs.runs.map(({ call }) => call), ...ahead.flatMap(({ call }) => call ?? [])]);
    const swatch = (colour: string) => html`<i style="background:${colour}"></i>`;
    const shaded = runs.runs.some(({ steps }) => steps.some(({ effort }) => effort !== undefined));
    const name: Record<Call, string> = { heat: 'heating', cool: 'cooling', fan: 'fan only' };
    return html`<div class="legend quiet">
      ${[...calls].map((call) =>
        shaded && call !== 'fan'
          ? html`<span class="pair">${[0, 1, 2].map((n) => swatch(`var(--${call}-${n})`))} ${name[call]}, low to flat out</span>`
          : html`<span class="pair">${swatch(colourOf(call, undefined))} ${name[call]}</span>`,
      )}
      ${this.#story.system.maxAirflow ? html`<span>Height is airflow</span>` : nothing}
      ${ahead.some(({ call }) => call) ? html`<span>Paler is expected</span>` : nothing}
    </div>`;
  }

  #summary(): string {
    if (!this.#options.ready) return 'Reading the past.';
    const { runs, formats, turningPoint, now } = this.#story;
    const counted = runs.of();
    const past = counted.length ? `${counted.length} runs in the last 12 hours, ${formats.duration(Runs.duration(counted))} in all.` : 'No heating or cooling in the last 12 hours.';
    return turningPoint && turningPoint.at > now
      ? `${past} ${formats.degrees(turningPoint.temperature)} outside by ${formats.time(turningPoint.at)}.`
      : past;
  }

  #outsideAt(at: number): number | undefined {
    const { ahead, house, now } = this.#story;
    if (at <= now) return house.weather.temperatures.at(at) ?? (now - at < MINUTE ? valueOf(house.weather.temperature) : undefined);
    return ahead.find((hour) => Math.abs(hour.at - at) <= HOUR / 2)?.temperature;
  }

  #x(at: number): number {
    return this.#options.width / 2 + ((at - this.#story.now) / HOUR) * this.#perHour;
  }

  #point = (event: PointerEvent): void => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const hours = (event.clientX - box.left - this.#options.width / 2) / this.#perHour;
    this.#read(this.#story.now + hours * HOUR);
  };

  /** A finger lifts after a tap; what it chose stays until the next one. */
  #leave = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') this.#options.onRead(undefined);
  };

  #key = (event: KeyboardEvent): void => {
    const at = this.#options.reading ?? this.#story.now;
    const step = { ArrowLeft: -HOUR / 4, ArrowRight: HOUR / 4 }[event.key];
    if (step) this.#read(at + step);
    else if (event.key === 'Escape') this.#options.onRead(undefined);
    else return;
    event.preventDefault();
  };

  #read(at: number): void {
    const { now } = this.#story;
    this.#options.onRead(Math.max(now - SPAN, Math.min(now + SPAN, at)));
  }
}

const colourOf = (call: Call, effort: number | undefined): string =>
  call === 'fan' ? 'var(--quiet)' : `var(--${call}-${effort === undefined ? 0 : stageOf(effort)})`;
