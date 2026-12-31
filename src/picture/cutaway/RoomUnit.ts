import { nothing, svg } from 'lit';
import type { UnitKind } from '../../model/House.ts';
import type { UnitFacts } from '../FlowFacts.ts';
import { Airflow } from './Furnace.ts';
import { downward, drift, halo, path, type Drawing } from './strokes.ts';

/** Before it is scaled. A heater stands on its feet at 0, a wall unit hangs down from 0. */
const SIZE: Record<UnitKind, readonly [width: number, height: number]> = { space_heater: [16, 27], wall_unit: [40, 13] };
const BARS = [-18, -14.5, -11, -7.5];

/** Where a unit is in the picture: the middle of its feet, or of its top on the wall. */
export interface Spot {
  unit: UnitFacts;
  x: number;
  y: number;
  size: number;
  /** The floor below it. */
  floor: number;
}

/** Equipment that stands in a room: a heater on the floor, or a unit on the wall. Its air starts at the unit, not at a vent. */
export class RoomUnit {
  readonly unit: UnitFacts;
  readonly #spot: Spot;
  readonly #plume: string;

  constructor(spot: Spot, n: number) {
    this.unit = spot.unit;
    this.#spot = spot;
    this.#plume = `plume-unit-${n}`;
  }

  /** What to look at, in the picture's own measure. */
  get middle(): readonly [x: number, y: number] {
    const { unit: { kind }, x, y, size } = this.#spot;
    return [x, y + (SIZE[kind][1] / 2) * size * (kind === 'wall_unit' ? 1 : -1)];
  }

  get size(): readonly [width: number, height: number] {
    const { unit: { kind }, size } = this.#spot;
    return [SIZE[kind][0] * size, SIZE[kind][1] * size];
  }

  defs(): Drawing {
    const { air } = this.unit;
    return air ? downward(this.#plume, [[0, Airflow.supply(air), 0.75], [1, Airflow.supply(air), 0]]) : nothing;
  }

  render(): Drawing {
    const { x, y, size } = this.#spot;
    return svg`<g transform="translate(${x} ${y}) scale(${size})">${this.unit.kind === 'wall_unit' ? this.#onTheWall() : this.#onTheFloor()}
      ${this.unit.silent ? svg`<text x="0" y=${this.unit.kind === 'wall_unit' ? 10.5 : -8} font-size="11" font-weight="600" text-anchor="middle" style="fill:#fff;paint-order:stroke;stroke:#000;stroke-width:2">?</text>` : nothing}</g>`;
  }

  get #edge(): Drawing {
    const [width, height] = SIZE[this.unit.kind];
    if (!this.unit.fault) return nothing;
    return svg`<rect x=${-width / 2 - 1.5} y=${this.unit.kind === 'wall_unit' ? -1.5 : -height - 0.5} width=${width + 3} height=${height + 2} rx="4" fill="none" stroke="var(--fault-mark)" stroke-width="2.4" />`;
  }

  /** Bars that glow behind a grille, with the warmth drifting off to the side and up. */
  #onTheFloor(): Drawing {
    const { air } = this.unit;
    const cool = air?.mode === 'cool';
    const [bar, edge] = !air ? ['var(--part)', 'var(--part-lo)'] : cool ? ['#d8efff', 'var(--cool-1)'] : ['#ffb14a', '#d9400e'];
    return svg`
      <ellipse cx="0" cy="0" rx="11" ry="1.6" opacity=".2" />
      ${air && !cool ? halo('fire', 0, -13, 24, 23, 0.75) : nothing}
      ${air ? [0, 1, 2].map((n) => drift(`M10 ${-6 - n * 6}q7 0 11 -5t12 -5`, Airflow.supply(air), 1.5, [7, 9 + n * 3], 9 + n, 0.8)) : nothing}
      ${path('M-6 -0.9H6', 'var(--part-lo)', 1.8)}
      <rect x="-8" y="-27" width="16" height="25.5" rx="3" fill="url(#steel)" stroke="var(--part-lo)" stroke-width=".6" />
      <rect x="-5.8" y="-21" width="11.6" height="17" rx="1.2" fill="var(--cavity-lo)" />
      ${BARS.map((y) => svg`${path(`M-4 ${y}H4`, edge, 2.3)}${path(`M-4 ${y}H4`, bar, 1.1)}`)}
      <path d="M-3 -21V-4M0 -21V-4M3 -21V-4" stroke="var(--steel-lo)" stroke-width=".5" />
      <rect x="-3" y="-25" width="6" height="2.2" rx=".6" fill=${air ? '#ffd873' : 'var(--cavity)'} />${this.#edge}`;
  }

  /** A long box with a flap below, open while it blows. */
  #onTheWall(): Drawing {
    const { air } = this.unit;
    const { y, size, floor } = this.#spot;
    return svg`
      ${air ? Airflow.falling({ x: 0, y: 12, height: Math.min(44, (floor - y) / size - 16), spread: 19, fill: this.#plume, colour: Airflow.supply(air), share: air.share }) : nothing}
      <rect x="-20" y="0" width="40" height="13" rx="3" fill="url(#steel)" stroke="var(--part-lo)" stroke-width=".6" />
      <path d="M-17 3.2H17" stroke="var(--steel-lo)" stroke-width=".6" />
      <rect x="-16.5" y="8.6" width="33" height=${air ? 3.2 : 1.4} rx=".7" fill="var(--cavity-lo)" />
      ${air ? path('M-16 12.6H16', 'var(--part-hi)', 1.2) : nothing}
      <circle cx="15.500" cy="5.900" r="1" fill=${air ? '#4fbf7a' : 'var(--part-lo)'} />${this.#edge}`;
  }
}
