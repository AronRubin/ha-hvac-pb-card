import { nothing, svg, type SVGTemplateResult } from 'lit';
import { SPAN } from '../analysis/Runs.ts';
import type { Held } from '../analysis/Story.ts';
import type { Formats } from '../Formats.ts';
import type { Series } from '../model/Series.ts';
import { icon, type IconName } from './icons.ts';
import { lately, TimeAxis } from './TimeAxis.ts';

/** Something that switched on and off under the line, such as a humidifier. */
export interface TrendLane {
  name: string;
  icon: IconName;
  colour: string;
  runs: readonly { from: number; to: number }[];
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
  /** The whole drawing in words. */
  description: string;
}

/** Room for the numbers, beside the line and never under it. */
const GUTTER = 40;
const TOP = 8;
const HEIGHT = 62;
const LANE = 32;
const LINE_OF_TEXT = 14;

/** The last twelve hours of one reading against its good range. */
export function renderTrend({ now, formats, series, band, name, least, lanes = [], description }: TrendOptions, width: number): SVGTemplateResult {
  const axis = new TimeAxis(now - SPAN, now, GUTTER, width - 8);
  const stretches = lately(series, now);
  const edges = band.at(-1);
  const values = [...stretches.flat().map(([, value]) => value), ...band.flatMap(({ low, high }) => [low, Math.min(high, low + least)])];
  const [lowest, highest] = values.length ? [Math.min(...values), Math.max(...values)] : [0, 1];
  const middle = (lowest + highest) / 2;
  const span = Math.max(least, (highest - lowest) * 1.15);
  const y = (value: number) => Math.max(TOP, Math.min(TOP + HEIGHT, TOP + HEIGHT / 2 - ((value - middle) / span) * HEIGHT));
  const lanesTop = TOP + HEIGHT + 22;
  const height = lanesTop + lanes.length * LANE + (lanes.length ? 12 : 0);
  const last = stretches.at(-1)?.at(-1);
  const labels = edges ? apart(y(edges.high), y(edges.low)) : undefined;
  return svg`<svg class="trend" width=${width} height=${height} viewBox="0 0 ${width} ${height}" role="img" aria-label=${description}>
    ${band.map(({ from, to, low, high }) => {
      const [left, right] = [axis.x(axis.clamp(from)), axis.x(axis.clamp(to))];
      return svg`<rect x=${left} y=${y(high)} width=${Math.max(0, right - left)} height=${Math.max(2, y(low) - y(high))} fill="var(--tint)" opacity=".2" />`;
    })}
    ${edges && name(edges.low) === name(edges.high)
      ? svg`<text class="quiet" x=${GUTTER - 7} y=${y((edges.low + edges.high) / 2) + 4} font-size="12" text-anchor="end">${name(edges.low)}</text>`
      : edges && labels
      ? svg`<text class="quiet" x=${GUTTER - 7} y=${labels[0] + 4} font-size="12" text-anchor="end">${name(edges.high)}</text>
        <text class="quiet" x=${GUTTER - 7} y=${labels[1] + 4} font-size="12" text-anchor="end">${name(edges.low)}</text>`
      : nothing}
    ${stretches.map((points) => svg`<path d=${axis.path(points, y)} fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linejoin="round" />`)}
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
