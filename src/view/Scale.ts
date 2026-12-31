import { svg, type SVGTemplateResult } from 'lit';

export interface ScaleOptions {
  from: number;
  to: number;
  /** The good range. */
  low: number;
  high: number;
  dots: { value: number; colour: string }[];
  /** The numbers under it, one or two. Left out where another scale beside it already has them. */
  names?: readonly { value: number; text: string }[];
}

/** Two numbers under a scale need at least this much between their middles. */
const LABEL_ROOM = 34;

/** A scale with its good range in the row's colour and a dot for now, drawn at its real size so its numbers never shrink. */
export function renderScale({ from, to, low, high, dots, names }: ScaleOptions, width: number): SVGTemplateResult {
  const x = (value: number) => 8 + ((Math.max(from, Math.min(to, value)) - from) / (to - from)) * (width - 16);
  const height = names ? 38 : 20;
  const middle = names ? 12 : 10;
  const places = apart(names?.map(({ value }) => x(value)) ?? [], width);
  return svg`<svg class="scale" width=${width} height=${height} viewBox="0 0 ${width} ${height}" aria-hidden="true">
    <rect x="2" y=${middle - 3} width=${width - 4} height="6" rx="3" fill="var(--track)" />
    <rect x=${x(low)} y=${middle - 3} width=${Math.max(4, x(high) - x(low))} height="6" rx="3" fill="var(--tint)" opacity=".6" />
    ${names?.map(({ text }, n) => svg`<text class="quiet" x=${places[n]} y="33" font-size="12" text-anchor="middle">${text}</text>`)}
    ${dots.map(({ value, colour }) => svg`<circle cx=${x(value)} cy=${middle} r="6" fill=${colour} stroke="var(--card)" stroke-width="2" />`)}
  </svg>`;
}

/** Moves two labels away from each other and keeps both inside the scale. */
function apart(middles: number[], width: number): number[] {
  const [edge, last] = [14, width - 14];
  const inside = (x: number) => Math.max(edge, Math.min(last, x));
  if (middles.length < 2) return middles.map(inside);
  const [low, high] = middles as [number, number];
  const push = Math.max(0, (LABEL_ROOM - (high - low)) / 2);
  const first = Math.min(inside(low - push), last - LABEL_ROOM);
  return [first, Math.max(inside(high + push), first + LABEL_ROOM)];
}
