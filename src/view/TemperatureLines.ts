import { nothing, svg, type SVGTemplateResult } from 'lit';
import { HOUR, MINUTE, SPAN } from '../analysis/Runs.ts';
import type { Held, Story } from '../analysis/Story.ts';
import { valueOf } from '../model/Reading.ts';
import { Series } from '../model/Series.ts';
import { icon } from './icons.ts';
import { lately, sampled, type Point, type TimeAxis } from './TimeAxis.ts';

const TOP = 24;
/** The scale never covers less than this many °F, so that a calm day does not look like a wild one. */
const LEAST = 24;
/** Labels closer than this to another are left out. */
const APART = 44;

/**
 * Indoors and outdoors on one scale. The space between the two lines is what the system works against, so it is
 * shaded. The band behind the indoor line is what is being held. Several zones are their average, on a band from the
 * coldest to the warmest.
 */
export class TemperatureLines {
  readonly #story: Story;
  readonly #axis: TimeAxis;
  readonly #height: number;
  readonly #outdoors: Point[][];
  readonly #indoors: Point[][];
  readonly #held: Held[];
  /** From the coldest to the warmest zone, when there are several. */
  readonly #spread: readonly (readonly [coldest: Point[], warmest: Point[]])[];
  readonly #y: (value: number) => number;

  constructor(story: Story, axis: TimeAxis, height: number) {
    this.#story = story;
    this.#axis = axis;
    this.#height = height;
    const { now } = story;
    const degree = story.house.temperatureUnit === '°C' ? 5 / 9 : 1;
    this.#outdoors = sampled((at) => this.outdoorsAt(at), now - SPAN, now + SPAN - HOUR / 2, HOUR / 2, 3);
    const zones = story.zones.map(({ temperatures }) => temperatures);
    this.#indoors = lately(Series.mean(zones), now);
    const [coldest, warmest] = [Math.min, Math.max].map((pick) => lately(Series.together(zones, (all) => pick(...all)), now));
    this.#spread = zones.length < 2 ? [] : coldest!.map((points, n) => [points, warmest![n]!]);
    // A single target still gets a band one degree wide.
    const held = new Map(story.zones.map((zone) => [JSON.stringify(story.heldBy(zone)), story.heldBy(zone)]));
    this.#held = [...held.values()].flat().map((one) => ({ ...one, high: Math.max(one.high, one.low + degree) }));
    const values = [
      ...[...this.#outdoors, ...this.#indoors, ...this.#spread.flat()].flat().map(([, value]) => value),
      ...this.#held.flatMap(({ low, high }) => [low, Math.min(high, low + 10 * degree)]),
    ];
    const [least, most] = [Math.min(...values), Math.max(...values)];
    const middle = (least + most) / 2;
    const span = Math.max(LEAST * degree, most - least);
    this.#y = (value) => TOP + height / 2 - ((value - middle) / span) * (height - 8);
  }

  get bottom(): number {
    return TOP + this.#height;
  }

  /** Where the line that marks the present starts: at the upper of the two. */
  get top(): number {
    return Math.min(this.#place(this.#indoors) ?? this.bottom, this.#place(this.#outdoors) ?? this.bottom);
  }

  /** How high a line is now. It is evened out, so a little off the reading itself. */
  #place(stretches: Point[][]): number | undefined {
    const { now } = this.#story;
    const here = stretches.flat().find(([at]) => Math.abs(at - now) < MINUTE);
    return here && this.#y(here[1]);
  }

  /** The coldest and the warmest zone. */
  indoorsAt(at: number): readonly [low: number, high: number] | undefined {
    const { now, zones } = this.#story;
    if (at > now) return undefined;
    const known = zones.flatMap(({ temperature, temperatures }) => (at === now ? valueOf(temperature) : temperatures.at(at)) ?? []);
    return known.length ? [Math.min(...known), Math.max(...known)] : undefined;
  }

  outdoorsAt(at: number): number | undefined {
    const { hours, house, now } = this.#story;
    if (at <= now) return house.weather.temperatures.at(at) ?? (now - at < MINUTE ? valueOf(house.weather.temperature) : undefined);
    return hours.find((hour) => Math.abs(hour.at - at) <= HOUR / 2)?.temperature;
  }

  render(): SVGTemplateResult {
    const y = this.#y;
    const { now } = this.#story;
    const line = (stretches: Point[][], colour: string) =>
      stretches.map((points) => svg`<path d=${this.#axis.path(points, y)} fill="none" stroke=${colour} stroke-width="2.2" stroke-linejoin="round" />`);
    const clamp = (at: number) => Math.max(TOP - 10, Math.min(this.bottom + 2, at));
    const insideAbove = this.#insideAbove(now);
    return svg`
      <defs><linearGradient id="between" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1=${insideAbove ? TOP : this.bottom} y2=${insideAbove ? this.bottom : TOP}>
        <stop offset="0" stop-color="var(--indoors)" stop-opacity=".2" /><stop offset="1" stop-color="var(--outdoors)" stop-opacity=".2" /></linearGradient></defs>
      ${this.#indoors.map((points) => this.#between(points))}
      ${this.#spread.map(([coldest, warmest]) => svg`<path d="${this.#axis.path(coldest, y)}${this.#axis.path(warmest.toReversed(), y).replace('M', 'L')}Z" fill="var(--indoors)" opacity=".3" />`)}
      ${this.#held.map(({ from, to, low, high }) => {
        const [upper, lower] = [clamp(y(high)), clamp(y(low))];
        return svg`<rect x=${this.#axis.x(from)} y=${upper} width=${Math.max(0, this.#axis.x(to) - this.#axis.x(from))} height=${Math.max(2, lower - upper)} fill="var(--indoors)" opacity=${this.#spread.length ? 0.1 : 0.17} />`;
      })}
      ${line(this.#outdoors, 'var(--outdoors)')}${line(this.#indoors, 'var(--indoors)')}
      ${this.#beginning(this.#indoors[0], 'home', 'var(--indoors)', true)}${this.#beginning(this.#outdoors[0], 'cloud', 'var(--outdoors)', false)}`;
  }

  /** Drawn last, over everything else in the chart. */
  labels(): SVGTemplateResult {
    const { now, formats } = this.#story;
    const [inside, outside] = [this.indoorsAt(now), this.outdoorsAt(now)];
    const insideAbove = this.#insideAbove(now);
    const present = (range: readonly [number, number] | undefined, line: Point[][], colour: string, above: boolean) => {
      const y = this.#place(line);
      if (!range || y === undefined) return nothing;
      const text = formats.range(...range);
      const x = this.#axis.x(now);
      return svg`<circle cx=${x} cy=${y} r="4.5" fill=${colour} stroke="var(--card)" stroke-width="2" />
        ${label(x + 8 + text.length * 4.3, y + (above ? -6 : 16), text)}`;
    };
    return svg`
      ${this.#extremes().map(([at, value]) => {
        const [x, y] = [this.#axis.x(at), this.#y(value)];
        return svg`<circle cx=${x} cy=${y} r="3.5" fill="var(--card)" stroke="var(--outdoors)" stroke-width="2" />
          ${label(x, y + (this.#insideAbove(at) ? 19 : -9), formats.degrees(value))}`;
      })}
      ${present(outside === undefined ? undefined : [outside, outside], this.#outdoors, 'var(--outdoors)', !insideAbove)}${present(inside, this.#indoors, 'var(--indoors)', insideAbove)}`;
  }

  /** Whether indoors is the upper line. After now, against the temperature indoors now. */
  #insideAbove(at: number): boolean {
    const inside = this.indoorsAt(Math.min(at, this.#story.now));
    const outside = this.outdoorsAt(at);
    return inside === undefined || outside === undefined || (inside[0] + inside[1]) / 2 >= outside;
  }

  #between(indoors: Point[]): SVGTemplateResult {
    const [from, to] = [indoors[0]![0], indoors.at(-1)![0]];
    const beside = this.#outdoors.flat().filter(([at]) => at >= from - 1 && at <= to + 1);
    if (beside.length < 2) return svg``;
    const [start, end] = [beside[0]![0], beside.at(-1)![0]];
    const line = indoors.filter(([at]) => at >= start - HOUR / 2 && at <= end + HOUR / 2);
    return svg`<path d="${this.#axis.path(line, this.#y)}${this.#axis.path(beside.toReversed(), this.#y).replace('M', 'L')}Z" fill="url(#between)" />`;
  }

  /** The coldest and warmest moments outdoors, where they have room for a number. */
  #extremes(): Point[] {
    const { now, house } = this.#story;
    const { x, left, right } = { x: (at: number) => this.#axis.x(at), left: this.#axis.left, right: this.#axis.right };
    const all = this.#outdoors.flat();
    if (!all.length) return [];
    const present = this.outdoorsAt(now);
    const free = all.filter(([at, value]) =>
      x(at) > left + APART && x(at) < right - 12 && Math.abs(x(at) - x(now)) > APART && (present === undefined || Math.abs(value - present) >= 1.5));
    const values = all.map(([, value]) => value);
    if (Math.max(...values) - Math.min(...values) < (house.temperatureUnit === '°C' ? 2 : 3)) return [];
    const pick = (better: (a: number, b: number) => boolean) => free.reduce<Point | undefined>((best, p) => (!best || better(p[1], best[1]) ? p : best), undefined);
    const [low, high] = [pick((a, b) => a < b), pick((a, b) => a > b)];
    if (!low || !high) return [];
    // A line that only rises or falls has its ends beside the free space, and a number there would name nothing.
    const real = [low, high].filter((p) => p[1] <= Math.min(...values) + 1 || p[1] >= Math.max(...values) - 1);
    return real.length === 2 && Math.abs(x(low[0]) - x(high[0])) < APART ? [real[0]!] : real;
  }

  /** What a line is, at its start and on its free side. */
  #beginning(points: Point[] | undefined, name: 'home' | 'cloud', colour: string, indoors: boolean): SVGTemplateResult | typeof nothing {
    if (!points) return nothing;
    const [at, value] = points[0]!;
    const above = this.#insideAbove(at) === indoors;
    return svg`<g color=${colour} transform="translate(${this.#axis.x(at)} ${this.#y(value) + (above ? -20 : 5)})">${icon(name, 15)}</g>`;
  }
}

const label = (x: number, y: number, text: string) =>
  svg`<text class="halo" x=${x} y=${y} font-size="13.5" font-weight="600" text-anchor="middle">${text}</text>`;
