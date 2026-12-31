import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import { callersAt, HOUR, MINUTE, Runs, SPAN, type Call } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import type { SystemStory } from '../analysis/SystemStory.ts';
import { airflowUnit } from '../model/Reading.ts';
import type { SystemReadings } from '../model/House.ts';
import { gapTo } from '../model/ZoneReadings.ts';
import { icon, type IconName } from './icons.ts';
import { widthOf, type Labels } from './Labels.ts';
import { TemperatureLines } from './TemperatureLines.ts';
import { TimeAxis } from './TimeAxis.ts';
import { HUE, WorkLane, workOf } from './WorkLane.ts';

export interface DayChartOptions {
  /** Width of the card's content, in pixels. The chart is drawn at its real size so its text never shrinks. */
  width: number;
  large: boolean;
  /** History has arrived. Until then the chart must not look like a day without runs. */
  ready: boolean;
  /** Lines over the runs, for someone who can't tell the colours apart. */
  patterns: boolean;
  labels: Labels;
  /** The moment being read out, in milliseconds. */
  reading?: number;
  onResize: () => void;
  onRead: (at: number | undefined) => void;
}

const AIR_LANE = 30;
/** Room for a lane's name above it. */
const CAPTION = 18;
const CALL_ICON: Record<Call, IconName> = { heat: 'flame', cool: 'snow', fan: 'fan' };
const DOING: Record<Call, string> = { heat: 'heating', cool: 'cooling', fan: 'fan only' };

/**
 * Twelve hours back and twelve ahead on one time axis: how warm it is indoors and outdoors, and below it how hard the
 * system works against the difference. A block's width is time, its height work, its hue the kind of call. Each system
 * has a lane of its own, named when there are several.
 */
export class DayChart {
  readonly #story: Story;
  readonly #options: DayChartOptions;
  readonly #axis: TimeAxis;
  readonly #temperatures: TemperatureLines;
  readonly #lanes: WorkLane[];
  readonly #floor: number;
  /** Where the airflow starts, and whose it is, when it is shown. */
  readonly #air?: { top: number; system: SystemReadings };

  constructor(story: Story, options: DayChartOptions) {
    const { width, large, patterns } = options;
    const { now, systems, shown } = story;
    this.#story = story;
    this.#options = options;
    this.#axis = TimeAxis.day(now, width);
    this.#temperatures = new TemperatureLines(story, this.#axis, large ? 132 : 84);
    const { bottom } = this.#temperatures;
    if (systems.length === 1) this.#lanes = [new WorkLane(systems[0]!, this.#axis, bottom + (large ? 38 : 20), large ? 64 : 50, patterns)];
    else {
      const height = systems.length > 2 ? (large ? 44 : 28) : large ? 52 : 36;
      this.#lanes = systems.map((one, n) => new WorkLane(one, this.#axis, bottom + 44 + n * (height + CAPTION + 10), height, patterns));
    }
    this.#floor = this.#lanes.at(-1)!.floor;
    const measured = [shown, ...systems].find(({ system: { maxAirflow, airflows } }) => maxAirflow && airflows.points.length)?.system;
    if (large && options.ready && measured) {
      this.#air = { top: this.#floor + 26, system: measured };
      this.#floor = this.#air.top + AIR_LANE;
    }
  }

  render(): TemplateResult {
    const { large, onResize } = this.#options;
    if (!large)
      return html`<button class="chart" aria-expanded="false" @click=${onResize}>
        <span class="unseen">Enlarge the chart. ${this.#summary()}</span>
        <span class="chart-head" aria-hidden="true">${this.#words()}<span class="quiet">${icon('more', 18)}</span></span>
        ${this.#drawing()}
      </button>`;
    return html`<div class="chart large">
      <button class="chart-head" aria-expanded="true" @click=${onResize}>
        <span class="unseen">Shrink the chart</span>${this.#words()}<span class="quiet">${icon('less', 18)}</span>
      </button>
      ${this.#readout()}
      <div class="scrub" tabindex="0" role="group" aria-label="${this.#summary()} Use the arrow keys to read a moment."
        @pointermove=${this.#point} @pointerdown=${this.#point} @pointerleave=${this.#leave} @keydown=${this.#key}>
        ${this.#drawing()}
      </div>
      ${this.#legend()}
    </div>`;
  }

  /** What the chart adds up to, before anyone reads it. */
  #words(): TemplateResult {
    const { formats, systems } = this.#story;
    if (systems.length > 1) return html`<span><small>${this.#options.ready ? 'Last 12 hours' : 'Reading the past…'}</small></span><span><small>Next 12 hours</small></span>`;
    const { runs, expected } = systems[0]!;
    const { calls, call, known } = this.#counted(systems[0]!);
    const past = !this.#options.ready
      ? html`<b>Reading the past…</b>`
      : calls.length
        ? html`${icon(CALL_ICON[call], 17)}<b>${formats.duration(Runs.duration(calls))}</b><span class="quiet">in ${calls.length} ${calls.length > 1 ? 'runs' : 'run'}</span>`
        : html`<b>${known ? 'No runs' : 'No history'}</b>`;
    return html`
      <span><small>Last 12 hours${runs.silences.length && known && this.#options.ready ? ', with gaps' : ''}</small><span class="pair">${past}</span></span>
      <span><small>Next 12 hours</small><span class="pair">${expected
        ? html`<b>${roughly(expected.duration)}</b><span class="quiet">of ${DOING[expected.call]}</span>`
        : html`<b>No estimate</b>`}</span></span>`;
  }

  /** What each lane is, how long it ran and how long it should. */
  #captions(): SVGTemplateResult {
    const { formats, now } = this.#story;
    const half = this.#axis.x(now) - this.#axis.left;
    return svg`${this.#lanes.map(({ story, top }) => {
      const { calls, known } = this.#counted(story);
      const ran = !this.#options.ready ? '' : calls.length ? formats.duration(Runs.duration(calls)) : known ? 'no runs' : 'no history';
      const { expected } = story;
      return svg`<text class="halo" x=${this.#axis.left} y=${top - 6} font-size="13"><tspan font-weight="600">${this.#options.labels.system(story.system, half - 14 - widthOf(ran, 13), 13.5)}</tspan><tspan class="quiet" dx="6">${ran}</tspan></text>
        <text class="quiet halo" x=${this.#axis.x(now) + 12} y=${top - 6} font-size="13">${expected ? `${roughly(expected.duration)} of ${DOING[expected.call]}` : 'no estimate'}</text>`;
    })}`;
  }

  /** Heating and cooling, or the fan when nothing else ran. */
  #counted({ runs, activity, expected }: SystemStory) {
    const counted = runs.of();
    const calls = counted.length ? counted : runs.of('fan');
    const call: Call = calls.at(-1)?.call ?? expected?.call ?? (activity === 'cooling' ? 'cool' : 'heat');
    return { calls, call, known: !runs.silences.some(({ from, to }) => to - from > 11 * HOUR) };
  }

  #drawing(): SVGTemplateResult {
    const { width, large, ready, reading } = this.#options;
    const { formats, now } = this.#story;
    const [height, x] = [this.#floor + 24, (at: number) => this.#axis.x(at)];
    const wide = width > 400;
    const marks = this.#axis.marks(formats, large && wide ? 3 : 6, now, 42);
    return svg`<svg width=${width} height=${height} viewBox="0 0 ${width} ${height}" aria-hidden="true">
      ${large ? marks.map(({ at }) => svg`<path d="M${x(at)} 16V${this.#floor}" stroke="var(--line)" />`) : nothing}
      ${ready ? this.#temperatures.render() : nothing}
      ${this.#lanes.map((lane) => lane.render(ready))}
      ${this.#lanes.length > 1 ? this.#captions() : large ? svg`<text class="quiet halo" x=${this.#axis.right} y=${this.#temperatures.bottom + 33} font-size="12" text-anchor="end">flat out</text>` : nothing}
      ${this.#airflow()}
      <path d="M${x(now)} ${this.#temperatures.top}V${this.#floor}" stroke="var(--ink)" stroke-width="1.6" />
      ${ready ? this.#temperatures.labels() : nothing}
      ${marks.map(({ at, text }) => svg`<path d="M${x(at)} ${this.#floor}v4" stroke="var(--quiet)" />
        <text class="quiet" x=${Math.max(34, Math.min(width - 34, x(at)))} y=${this.#floor + 18} font-size="12.5" text-anchor="middle">${text}</text>`)}
      <text x=${x(now)} y=${this.#floor + 18} font-size="12.5" font-weight="600" text-anchor="middle">now</text>
      ${reading === undefined ? nothing : svg`<path d="M${x(reading)} 12V${this.#floor}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 3" />`}
    </svg>`;
  }

  #airflow(): SVGTemplateResult | typeof nothing {
    if (!this.#air) return nothing;
    const { top, system } = this.#air;
    const { now, formats } = this.#story;
    const floor = top + AIR_LANE;
    const known = system.airflows.stretches(now - SPAN, now).filter((s): s is typeof s & { value: number } => s.value !== undefined);
    const [x, y] = [(at: number) => this.#axis.x(at).toFixed(1), (flow: number) => (floor - Math.min(1, flow / system.maxAirflow!) * AIR_LANE).toFixed(1)];
    const shape = known.map(({ from, to, value }) => `M${x(from)} ${floor}V${y(value)}H${x(to)}V${floor}Z`).join('');
    const line = known.map(({ from, to, value }, n) => `${n && known[n - 1]!.to === from ? 'V' : `M${x(from)} `}${y(value)}H${x(to)}`).join('');
    return svg`<path d=${shape} fill="var(--quiet)" opacity=".25" /><path d=${line} fill="none" stroke="var(--quiet)" stroke-width="1.6" />
      <path d="M${this.#axis.left} ${floor + 0.5}H${this.#axis.right}" stroke="var(--line)" />
      <text class="quiet" x=${this.#axis.x(now) + 10} y=${floor - 6} font-size="12.5">Airflow${this.#lanes.length > 1 ? ', ' + this.#options.labels.system(system, 70, 12.5) : ''}, up to ${formats.number(system.maxAirflow!)} ${airflowUnit(system.airflow)}</text>`;
  }

  /** Every fact keeps its place, so nothing jumps while a finger moves along the chart. */
  #readout(): TemplateResult {
    const { reading, labels, width } = this.#options;
    const { formats, now, zones, systems } = this.#story;
    const at = reading ?? now;
    const [inside, outside] = [this.#temperatures.indoorsAt(at), this.#temperatures.outdoorsAt(at)];
    const target = at <= now && zones.length === 1 ? zones[0]!.targets.at(at) : undefined;
    const gap = target && inside ? Math.round(gapTo(target, inside[0])) : 0;
    const flow = at <= now ? this.#air?.system.airflows.at(at) : undefined;
    const several = systems.length > 1;
    // Which of the zones that share equipment asked for it. With one zone that says nothing.
    const callers = (story: SystemStory, call: Call | undefined, beside: string) =>
      story.system.zones.length > 1 && call && at <= now ? labels.zones(callersAt(story.system, call, at), width - 76 - widthOf(beside, 14.5), 14.5) : '';
    const airflow = this.#air && fact('fan', 'var(--ink-2)', 'Airflow', flow === undefined ? undefined : `${formats.number(flow)} ${airflowUnit(this.#air.system.airflow)}`);
    const work = systems.map((story) => {
      const { call, words } = this.#doingAt(story, at);
      const name = several ? labels.system(story.system, width - 76 - widthOf(words, 14.5), 14) : '';
      const asked = callers(story, call, several ? `${name} ${words}, for ` : 'For ');
      const said = several ? html`<span class="quiet">${name}</span> <b>${words}${asked ? `, for ${asked}` : ''}</b>` : html`<b>${words}</b>`;
      return html`<span class="pair system"><span style="color:${call ? HUE[call] : 'var(--quiet)'}">${icon(CALL_ICON[call ?? this.#counted(story).call], 17)}</span><span class="unseen">System</span><span class="says">${said}</span></span>
        ${!several && story.system.zones.length > 1 ? html`${airflow ?? nothing}<span class="pair asked"><span class="quiet">For</span><b>${asked || '–'}</b></span>` : nothing}`;
    });
    const time = reading === undefined ? 'Now' : formats.time(Math.round(at / (5 * MINUTE)) * 5 * MINUTE);
    const weather = [
      fact('home', 'var(--indoors)', 'Indoors', inside && `${formats.range(...inside)}${gap ? `, ${formats.gap(gap)}` : ''}`),
      fact('cloud', 'var(--outdoors)', 'Outdoors', outside === undefined ? undefined : formats.degrees(outside)),
    ];
    if (zones.length > 1)
      return html`<div class="readout several ${several ? '' : 'shared'}" aria-live="polite"><b>${time}</b>${weather}${work}${several ? (airflow ?? nothing) : nothing}</div>`;
    return html`<div class="readout" aria-live="polite">
      <b>${time}</b>${work}${weather}${airflow ?? nothing}
    </div>`;
  }

  #doingAt({ runs, ahead, now, expected, system }: SystemStory, at: number): { call?: Call; words: string } {
    if (at > now) {
      const hour = ahead.find((h) => h.at <= at && at < h.at + HOUR);
      if (!hour?.call) return { words: expected ? 'resting' : 'no estimate' };
      return { call: hour.call, words: `${DOING[hour.call]} ${Math.round(hour.share * 60)} min an hour` };
    }
    if (!this.#options.ready || runs.silences.some(({ from, to }) => from <= at && at <= to)) return { words: 'unknown' };
    const run = runs.runs.find(({ from, to }) => from <= at && at <= to);
    const step = run?.steps.find(({ from, to }) => from <= at && at <= to);
    if (!run || !step) return { words: 'resting' };
    const { call } = run;
    if (step.kind === 'run-on') return { call, words: 'fan running on' };
    const work = call === 'fan' ? undefined : workOf(call, step);
    const about = call !== 'fan' && system.effortsEstimated[call].at(at) ? 'about ' : '';
    return { call, words: `${DOING[call]}${work === undefined ? '' : ` at ${about}${Math.round(work * 100)}%`}` };
  }

  #legend(): TemplateResult {
    const { systems, zones } = this.#story;
    const runs = systems.flatMap((story) => story.runs.runs);
    const expected = systems.find((story) => story.expected)?.expected;
    const held = zones.some((zone) => this.#story.heldBy(zone).length);
    const calls = [...new Set(runs.map(({ call }) => call))];
    const unsaid = runs.find(({ call, steps }) => steps.some((step) => step.kind === 'working' && workOf(call, step) === undefined));
    const said = runs.some(({ call, steps }) => call !== 'fan' && steps.some(({ effort }) => effort !== undefined));
    const item = (style: string, text: string) => html`<span class="pair"><i style=${style}></i>${text}</span>`;
    const pale = (call: Call, share: number) => `background:color-mix(in srgb,${HUE[call]} ${share}%,var(--card));outline:1px`;
    return html`<div class="legend quiet">
      ${calls.map((call) => item(`background:${HUE[call]}`, DOING[call]))}
      ${said ? html`<span>Height is how hard it works${systems.length > 1 ? ', up to flat out' : ''}</span>` : nothing}
      ${unsaid ? item(`${pale(unsaid.call, 45)} solid ${HUE[unsaid.call]}`, 'ran, how hard is not reported') : nothing}
      ${expected ? item(`${pale(expected.call, 22)} dashed ${HUE[expected.call]}`, 'expected, averaged over each hour') : nothing}
      ${zones.length > 1 ? item('background:color-mix(in srgb,var(--indoors) 40%,var(--card))', 'from the coldest zone to the warmest') : nothing}
      ${held ? item('background:color-mix(in srgb,var(--indoors) 22%,var(--card))', 'temperature being held') : nothing}
    </div>`;
  }

  #summary(): string {
    if (!this.#options.ready) return 'Reading the past.';
    const { formats, turningPoint, now } = this.#story;
    const past = this.#story.systems.map((story, _, { length }) => {
      const { calls, call, known } = this.#counted(story);
      const words = calls.length
        ? `${calls.length} ${calls.length > 1 ? 'runs' : 'run'} of ${DOING[call]} in the last 12 hours, ${formats.duration(Runs.duration(calls))} in all.`
        : known ? 'Nothing ran in the last 12 hours.' : 'No history of the last 12 hours.';
      return length > 1 ? `${story.system.name}: ${words}` : words;
    }).join(' ');
    return turningPoint && turningPoint.at > now ? `${past} ${formats.degrees(turningPoint.temperature)} outside by ${formats.time(turningPoint.at)}.` : past;
  }

  #point = (event: PointerEvent): void => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.#options.onRead(this.#axis.at(event.clientX - box.left));
  };

  /** A finger lifts after a tap; what it chose stays until the next one. */
  #leave = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') this.#options.onRead(undefined);
  };

  #key = (event: KeyboardEvent): void => {
    const at = this.#options.reading ?? this.#story.now;
    const step = { ArrowLeft: -HOUR / 4, ArrowRight: HOUR / 4 }[event.key];
    if (step) this.#options.onRead(this.#axis.clamp(at + step));
    else if (event.key === 'Escape') this.#options.onRead(undefined);
    else return;
    event.preventDefault();
  };
}

const fact = (name: IconName, colour: string, label: string, text: string | undefined) =>
  html`<span class="pair"><span style="color:${colour}">${icon(name, 17)}</span><span class="unseen">${label}</span><b>${text ?? '–'}</b></span>`;

const roughly = (duration: number): string => (duration < 45 * MINUTE ? 'under an hour' : `about ${Math.round(duration / HOUR)} h`);
