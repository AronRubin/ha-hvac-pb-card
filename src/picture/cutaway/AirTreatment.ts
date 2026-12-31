import { nothing, svg } from 'lit';
import type { FlowFacts } from '../FlowFacts.ts';
import { drift, halo, softGradient, type Drawing } from './strokes.ts';

/** What treats the air on its way round: a humidifier, a UV lamp and an electrostatic cell. Only drawn close up. */
export class AirTreatment {
  readonly #facts: FlowFacts;

  constructor(facts: FlowFacts) {
    this.#facts = facts;
  }

  defs(): Drawing {
    return softGradient('violet', '#a77bff');
  }

  render(): Drawing {
    const { parts } = this.#facts;
    const [lamp, cell] = [parts.has('uv_lamp'), parts.has('electrostatic_cell')];
    return svg`
      ${parts.has('humidifier') ? this.#humidifier() : nothing}
      ${lamp || cell
        ? svg`<g transform="translate(160 287)"><rect width="48" height="18" rx="2" fill="var(--cavity-lo)" stroke="var(--steel-hi)" stroke-width="1.5" />
          ${lamp ? svg`${halo('violet', 11, 9, 11, 9)}<path d="M11 3.5V14.5" stroke="#e9dcff" stroke-width="3.5" stroke-linecap="round" />` : nothing}
          ${cell ? [25, 30, 35, 40, 45].map((x, n) => svg`<path d="M${x} 2.5V15.5" stroke=${n % 2 ? '#8fb7d6' : '#e8edf1'} stroke-width="1.8" />`) : nothing}</g>`
        : nothing}`;
  }

  /** Right above the coil: water runs down a pad, and the warm air leaving the furnace takes it up. */
  #humidifier(): Drawing {
    return svg`<g transform="translate(123 134)">
      <path d="M6 1V-5H-6" fill="none" stroke="var(--copper)" stroke-width="2" />
      <rect width="28" height="23" rx="2.5" fill="var(--steel-hi)" stroke="var(--part-lo)" />
      <rect x="3" y="3" width="22" height="3" rx="1.5" fill="#5b9fd0" /><path d="M5 7.5H23V17H5Z" fill="#d9a862" />
      <path d="M5 10.5l3 -3M5 14.5l7 -7M6.5 17l9.5 -9.5M10.5 17l9.5 -9.5M14.5 17l8.5 -8.5M18.5 17l4.5 -4.5" stroke="#94652f" stroke-width="1.1" />
      <path d="M3 19H25" stroke="#5b9fd0" stroke-width="2" stroke-linecap="round" />
      ${this.#facts.humidifying ? [8, 14, 20].map((x, n) => drift(`M${x} 5V18`, '#e4f6ff', 1.6, [3, 6 + n], 8)) : nothing}</g>`;
  }
}
