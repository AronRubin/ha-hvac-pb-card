import { nothing, svg } from 'lit';
import type { RoomKind } from '../../model/RoomKind.ts';
import { halo, type Drawing } from './strokes.ts';

/** Each stands on the floor at 0 and reaches about 35 to either side. */
const PIECES: Record<Exclude<RoomKind, 'other'>, Drawing> = {
  living: svg`<path d="M-31 -5v-14a5.5 5.5 0 0 1 11 0v3H20v-3a5.5 5.5 0 0 1 11 0v14Z" />
    <path d="M-19 -17v-9a5 5 0 0 1 5 -5H14a5 5 0 0 1 5 5v9Z" opacity=".75" /><path class="line" d="M-26 -5v5M26 -5v5" />`,
  bedroom: svg`<path d="M-33 0V-31h5V-13H28a5 5 0 0 1 5 5V0h-4V-5H-28V0Z" /><rect x="-26" y="-21" width="17" height="7" rx="3" opacity=".75" />
    <path d="M-7 -14V-17a4 4 0 0 1 4 -4H24a6 6 0 0 1 6 7Z" opacity=".75" />`,
  study: svg`<path d="M-28 -21H28v4H-28ZM-25 -17h3V0h-3ZM22 -17h3V0h-3Z" /><path d="M-9 -39H14v14H-9ZM0 -25h5v4H0Z" opacity=".75" />`,
  kitchen: svg`<path d="M-24 -20H24v4H-24ZM-2 -16H2V-2H9V0H-9V-2H-2ZM-34 -30h3V-13h9V0h-3V-10h-6V0h-3ZM34 -30h-3V-13h-9V0h3V-10h6V0h3Z" />`,
};

/** Only enough to say which kind of room it is, in the wall's own colour. */
export class Furniture {
  readonly #lit: boolean;

  constructor(lit: boolean) {
    this.#lit = lit;
  }

  lamp(x: number, floor: number, height: number): Drawing {
    const top = floor - height;
    return svg`
      ${this.#lit ? halo('lamp', x, top + 10, height, height * 0.86, 0.8) : nothing}
      <g class="still"><path class="line" d="M${x - 7} ${floor}h14M${x} ${floor}V${top + 10}" />
        <path d="M${x - 10} ${top + 14}l4.5 -14h11l4.5 14z" class=${this.#lit ? 'lit' : ''} /></g>`;
  }

  /** Where a house without a furnace has no closet for it. */
  stairs(x: number, floor: number, height: number): Drawing {
    const steps = 9;
    const [run, rise] = [59 / steps, height / steps];
    return svg`<g class="still"><path d="M${x} ${floor}${Array.from({ length: steps }, () => `v${-rise}h${run}`).join('')}V${floor}Z" /></g>`;
  }

  /** A room of no kind in particular has a lamp. */
  piece(kind: RoomKind, x: number, floor: number, size: number): Drawing {
    if (kind === 'other') return this.lamp(x + 14 * size, floor, 40 * size);
    return svg`<g class="still" transform="translate(${x} ${floor}) scale(${size})">${PIECES[kind]}</g>`;
  }
}
