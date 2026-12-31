import { svg, type SVGTemplateResult } from 'lit';

export interface ScaleOptions {
  from: number;
  to: number;
  /** The good range. */
  low: number;
  high: number;
  value: number;
  colour: string;
}

/** A scale with its good range in the row's colour and a dot for now, to compare rooms with each other. */
export function renderScale({ from, to, low, high, value, colour }: ScaleOptions, width: number): SVGTemplateResult {
  const x = (at: number) => 8 + ((Math.max(from, Math.min(to, at)) - from) / (to - from)) * (width - 16);
  return svg`<svg class="scale" width=${width} height="20" viewBox="0 0 ${width} 20" aria-hidden="true">
    <rect x="2" y="7" width=${width - 4} height="6" rx="3" fill="var(--track)" />
    <rect x=${x(low)} y="7" width=${Math.max(4, x(high) - x(low))} height="6" rx="3" fill="var(--tint)" opacity=".6" />
    <circle cx=${x(value)} cy="10" r="6" fill=${colour} stroke="var(--card)" stroke-width="2" />
  </svg>`;
}
