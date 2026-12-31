import { nothing, svg } from 'lit';
import type { FlowFacts } from '../FlowFacts.ts';
import { drift, halo, softGradient, type Drawing } from './strokes.ts';

/**
 * The outdoor unit of an air conditioner or heat pump, 64 wide and 60 tall. While it cools, the heat taken from the rooms
 * rises from it. While it heats, it takes heat in from the air around it.
 */
export class OutdoorUnit {
  readonly #doing: FlowFacts['outdoorUnit'];

  constructor(doing: FlowFacts['outdoorUnit']) {
    this.#doing = doing;
  }

  defs(): Drawing {
    return softGradient('rejected', 'var(--glow)');
  }

  render(): Drawing {
    const doing = this.#doing;
    // The fan stands still during a defrost, so that the coil gets warm enough to melt the frost.
    const on = doing === 'cooling' || doing === 'heating';
    return svg`
      ${doing === 'heating'
        ? [16, 32, 48].map((x, n) => drift(`M${x} -36C${x + 5} -22 ${x - 5} -14 ${x} -2`, 'var(--heat)', 2.4, [12, 22 + n * 4], 24, 0.8))
        : nothing}
      ${doing === 'defrosting'
        ? [0, 1, 2].map((n) => svg`<circle class="away" style="--dx:4px;--dy:-30px;--every:3.6s;--late:${-n * 1.2}s" cx=${20 + n * 12} cy="-4" r=${4 + n} fill="var(--puff)" />`)
        : nothing}
      ${doing === 'cooling'
        ? svg`${halo('rejected', 32, -6, 50, 27, 0.75)}
          ${[16, 32, 48].map((x, n) => drift(`M${x} -2C${x - 5} -14 ${x + 5} -22 ${x} -36`, 'var(--heat)', 2.4, [12, 22 + n * 4], 24, 0.8))}`
        : nothing}
      <ellipse cx="32" cy="61" rx="38" ry="3.5" fill="#000" opacity=".3" />
      <rect x="2" y="56" width="60" height="4" fill="var(--part-lo)" />
      <rect width="64" height="57" rx="5" fill="url(#steel)" />
      ${[0, 1, 2, 3, 4, 5].map((n) => svg`<rect x="47" y=${10 + n * 7} width="12" height="2.6" rx="1.3" fill="var(--steel-lo)" />`)}
      <circle cx="24" cy="29" r="19.5" fill="var(--cavity-lo)" stroke="var(--steel-hi)" stroke-width="1.5" />
      <g class=${on ? 'spin' : ''} style="--every:.9s"><circle cx="24" cy="29" r="18" fill="transparent" />
        ${[0, 120, 240].map((turn) => svg`<path transform="translate(24 29) rotate(${turn})" d="M0 0C12 -2 13 -15 2 -17C-3 -12 0 -6 0 0Z" fill="var(--part-hi)" />`)}
        <circle cx="24" cy="29" r="4" fill="var(--part)" /></g>
      ${doing === 'unknown' ? svg`<text x="24" y="40" font-size="32" font-weight="600" text-anchor="middle" style="fill:#fff">?</text>` : nothing}
      ${[7, 13].map((r) => svg`<circle cx="24" cy="29" r=${r} fill="none" stroke="var(--steel-lo)" stroke-width=".8" opacity=".7" />`)}`;
  }
}
