import { nothing, svg, type SVGTemplateResult } from 'lit';
import { SPAN } from '../analysis/Runs.ts';
import type { Held } from '../analysis/Story.ts';
import type { Formats } from '../Formats.ts';
import type { Series } from '../model/Series.ts';
import { icon, type IconName } from './icons.ts';
import { lately, TimeAxis, type Point } from './TimeAxis.ts';

/** Something that switched on and off under the line, such as a humidifier. */
export interface TrendLane {
  name: string;
  icon: IconName;
  colour: string;
  runs: readonly { from: number; to: number }[];
  /** Also drawn in the closed row, without its name. */
  glance?: boolean;
}

export interface TrendOptions {
  now: number;
  formats: Formats;
  series: Series<number>;
  /** The good range over time. */
  band: readonly Held[];
  name: (value: number) => string;
  /** The scale never covers less than this, so that a calm day does not look like a wild one. */
  least: number;
  lanes?: readonly TrendLane[];
  /** A second line in the same unit, thinner, such as the one room that stands out. */
  beside?: { series: Series<number>; colour: string };
  /** What the closed row writes at the top of the good range, when a bare number would not say enough. */
  edge?: string;
  /** The whole drawing in words. */
  description: string;
}

/** Room for the numbers, beside the line and never under it. */
const GUTTER = 40;
const TOP = 8;
const HEIGHT = 62;
const LANE = 32;
const LINE_OF_TEXT = 14;

/** The lines of a trend, and where each value goes between two heights so that they and the good range all fit. */
function fitted({ now, series, beside, band, least }: TrendOptions, top: number, height: number) {
  const stretches = lately(series, now);
  const others = beside ? lately(beside.series, now) : [];
  const values = [...[...stretches, ...others].flat().map(([, value]) => value), ...band.flatMap(({ low, high }) => [low, Math.min(high, low + least)])];
  const [lowest, highest] = values.length ? [Math.min(...values), Math.max(...values)] : [0, 1];
  const middle = (lowest + highest) / 2;
  const span = Math.max(least, (highest - lowest) * 1.15);
  const y = (value: number) => Math.max(top, Math.min(top + height, top + height / 2 - ((value - middle) / span) * height));
  return { stretches, others, y };
}

const renderBand = (band: readonly Held[], axis: TimeAxis, y: (value: number) => number) =>
  band.map(({ from, to, low, high }) => {
    const [left, right] = [axis.x(axis.clamp(from)), axis.x(axis.clamp(to))];
    return svg`<rect x=${left} y=${y(high)} width=${Math.max(0, right - left)} height=${Math.max(2, y(low) - y(high))} fill="var(--tint)" opacity=".2" />`;
  });

const renderLines = (stretches: readonly Point[][], axis: TimeAxis, y: (value: number) => number, colour: string, thickness: number) =>
  stretches.map((points) => svg`<path d=${axis.path(points, y)} fill="none" stroke=${colour} stroke-width=${thickness} stroke-linejoin="round" />`);

/** Height of a closed row, so that the line for now runs on from one row to the next. */
const ROW = 64;

/** Whether there is a line to draw. */
export const hasPast = ({ series, now }: TrendOptions): boolean => lately(series, now).length > 0;

/**
 * The last twelve hours in a closed row, on the chart's own time axis: what the runs above did to the house. Only the
 * edge of the good range that the line is nearest to gets a number; the rest is a touch away. A moment being read in
 * the chart is marked here too.
 */
export function renderRecent(options: TrendOptions | undefined, axis: TimeAxis, now: number, reading?: number): SVGTemplateResult {
  const right = axis.x(now);
  return svg`<svg class="recent" width=${right} height=${ROW} viewBox="0 0 ${right} ${ROW}" aria-hidden="true">
    <path d="M${right} 0V${ROW}" stroke="var(--ink)" stroke-width="1.2" opacity=".35" />
    ${options && hasPast(options) ? renderRecentLines(options, axis) : nothing}
    ${reading === undefined || reading > now ? nothing : svg`<path class="reading" d="M${axis.x(reading)} 0V${ROW}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 3" />`}
  </svg>`;
}

function renderRecentLines(options: TrendOptions, axis: TimeAxis): SVGTemplateResult {
  const { now, name, edge, beside, lanes = [] } = options;
  // What is held next is known too, but this drawing ends now.
  const band = options.band.filter(({ from }) => from < now).map((held) => ({ ...held, to: Math.min(held.to, now) }));
  const { stretches, others, y } = fitted({ ...options, band }, 9, ROW - 20);
  const last = stretches.at(-1)!.at(-1)!;
  const held = band.at(-1);
  const near = held && (!edge && Math.abs(last[1] - held.low) <= Math.abs(last[1] - held.high) ? held.low : held.high);
  // The number goes on the side of the edge that the line leaves free where the number stands.
  const written = [...stretches, ...others].flat().filter(([at]) => axis.x(at) < axis.left + 90).map(([, value]) => y(value));
  const above = near !== undefined && !written.some((place) => place < y(near) && place > y(near) - 20);
  return svg`${renderBand(band, axis, y)}
    ${lanes.filter(({ glance }) => glance).flatMap(({ colour, runs }) => runs.map(({ from, to }) =>
      svg`<rect x=${axis.x(axis.clamp(from))} y=${ROW - 7} width=${Math.max(3, axis.x(to) - axis.x(axis.clamp(from)))} height="4" rx="2" fill=${colour} />`))}
    ${beside ? renderLines(others, axis, y, beside.colour, 1.4) : nothing}
    ${renderLines(stretches, axis, y, 'var(--ink)', 2.2)}
    ${near === undefined ? nothing : svg`<text class="quiet halo" x=${axis.left + 2} y=${above ? Math.max(12, y(near) - 5) : Math.min(ROW - (lanes.some(({ glance }) => glance) ? 14 : 9), y(near) + 14)} font-size="12">${edge ?? name(near)}</text>`}
    ${last[0] === now ? svg`<circle cx=${axis.x(now)} cy=${y(last[1])} r="4.5" fill="var(--ink)" stroke="var(--card)" stroke-width="2" />` : nothing}`;
}

/** The last twelve hours of one reading against its good range. */
export function renderTrend(options: TrendOptions, width: number): SVGTemplateResult {
  const { now, formats, band, name, beside, lanes = [], description } = options;
  const axis = new TimeAxis(now - SPAN, now, GUTTER, width - 8);
  const { stretches, others, y } = fitted(options, TOP, HEIGHT);
  const edges = band.at(-1);
  const lanesTop = TOP + HEIGHT + 22;
  const height = lanesTop + lanes.length * LANE + (lanes.length ? 12 : 0);
  const last = stretches.at(-1)?.at(-1);
  const labels = edges ? apart(y(edges.high), y(edges.low)) : undefined;
  return svg`<svg class="trend" width=${width} height=${height} viewBox="0 0 ${width} ${height}" role="img" aria-label=${description}>
    ${renderBand(band, axis, y)}
    ${edges && name(edges.low) === name(edges.high)
      ? svg`<text class="quiet" x=${GUTTER - 7} y=${y((edges.low + edges.high) / 2) + 4} font-size="12" text-anchor="end">${name(edges.low)}</text>`
      : edges && labels
      ? svg`<text class="quiet" x=${GUTTER - 7} y=${labels[0] + 4} font-size="12" text-anchor="end">${name(edges.high)}</text>
        <text class="quiet" x=${GUTTER - 7} y=${labels[1] + 4} font-size="12" text-anchor="end">${name(edges.low)}</text>`
      : nothing}
    ${beside ? renderLines(others, axis, y, beside.colour, 1.4) : nothing}
    ${renderLines(stretches, axis, y, 'var(--ink)', 2.2)}
    ${last ? svg`<circle cx=${axis.right} cy=${y(last[1])} r="4.5" fill="var(--ink)" stroke="var(--card)" stroke-width="2" />` : nothing}
    ${lanes.map(({ name: what, icon: symbol, colour, runs }, n) => {
      const top = lanesTop + n * LANE;
      return svg`<g color=${colour} transform="translate(${GUTTER - 26} ${top - 9})">${icon(symbol, 16)}</g>
        <text class="quiet" x=${GUTTER} y=${top} font-size="12">${what}</text>
        <path d="M${GUTTER} ${top + 10}H${axis.right}" stroke="var(--track)" stroke-width="2" />
        ${runs.map(({ from, to }) => svg`<rect x=${axis.x(axis.clamp(from))} y=${top + 6} width=${Math.max(3, axis.x(to) - axis.x(axis.clamp(from)))} height="8" rx="1.5" fill=${colour} />`)}`;
    })}
    ${[12, 6, 0].map((hours) => {
      const at = now - (hours / 12) * SPAN;
      return svg`<text class="quiet" x=${axis.x(at)} y=${height - 3} font-size="12" text-anchor=${['end', 'middle', 'start'][hours / 6]}>${hours ? formats.time(at) : 'now'}</text>`;
    })}
  </svg>`;
}

/** Keeps two numbers from touching when the range between them is narrow. */
function apart(upper: number, lower: number): [number, number] {
  const push = Math.max(0, (LINE_OF_TEXT - (lower - upper)) / 2);
  return [upper - push, lower + push];
}
