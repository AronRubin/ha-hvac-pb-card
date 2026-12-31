import { html, nothing, svg, type TemplateResult } from 'lit';
import type { PartStatus } from '../../analysis/PartStatus.ts';
import type { PartKind } from '../../model/House.ts';
import type { RoomUnit } from './RoomUnit.ts';
import type { Drawing } from './strokes.ts';

/** Where each part is touched by its line, from top to bottom, so that no two lines cross. */
const PLACE: Record<PartKind, readonly [x: number, y: number]> = {
  humidifier: [147, 146], air_conditioner: [152, 180], heat_pump: [152, 180], burner: [152, 212], electric_heater: [152, 212], fan: [152, 251],
  filter: [158, 272], uv_lamp: [170, 290], electrostatic_cell: [198, 297],
};
const ORDER = Object.keys(PLACE) as PartKind[];

const WIDTH = 440;
const [LEFT, RIGHT] = [214, 432];
const TALLEST_ROW = 46;
/** Close up, the picture runs from the top of the humidifier to the foot of the crawl space. */
const SEEN = 208;
const CENTRE_X = 137;
const TOP = 99;
/** A unit in a room is brought this near: as wide or as tall as fits beside the panel. */
const [WIDE, TALL] = [150, 118];

interface Row extends Omit<PartStatus, 'kind'> {
  /** What its line points at. A row that is about the whole has none. */
  at?: readonly [x: number, y: number];
}

interface View {
  zoom: number;
  /** Where the corner of the picture goes. */
  x: number;
  y: number;
}

/** Equipment seen from nearby: where the camera stands, and a panel that names every part with its value. */
export class CloseUp {
  /** The transform that brings the equipment near. */
  readonly camera: string;
  readonly #rows: readonly Row[];
  readonly #height: number;
  readonly #row: number;
  readonly #top: number;
  readonly #view: View;

  private constructor(rows: readonly Row[], height: number, view: View) {
    this.camera = `translate(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px) scale(${view.zoom.toFixed(3)})`;
    this.#rows = rows;
    this.#height = height;
    this.#view = view;
    this.#row = Math.min(TALLEST_ROW, (height - 28) / Math.max(1, rows.length));
    this.#top = (height - this.#row * rows.length) / 2;
  }

  /** The furnace. `lower` is how much lower it stands than in a house of one storey. */
  static ofFurnace(statuses: readonly PartStatus[], height: number, lower: number): CloseUp {
    const zoom = height / (SEEN + lower);
    const rows = statuses.toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).map((status): Row => {
      const [x, y] = PLACE[status.kind];
      return { ...status, at: [x, y + lower] };
    });
    return new CloseUp(rows, height, { zoom, x: 90 - CENTRE_X * zoom, y: 2 - TOP * zoom });
  }

  /** A unit in a room. The camera never looks past the edge of the picture. */
  static ofUnit({ unit, middle: [x, y], size: [width, tall] }: RoomUnit, height: number): CloseUp {
    const zoom = Math.min(WIDE / width, TALL / tall);
    const within = (to: number, length: number) => Math.min(0, Math.max(length - length * zoom, to));
    const rows = unit.rows.map((row, n): Row => (n ? row : { ...row, at: [x + width * 0.3, y] }));
    return new CloseUp(rows, height, { zoom, x: within(102 - x * zoom, WIDTH), y: within(height * 0.52 - y * zoom, height) });
  }

  /** From each part to its row. Outlined, so that they show over anything. */
  lines(): Drawing {
    const { zoom, x: left, y: top } = this.#view;
    const lines = this.#rows.flatMap(({ at }, n) => {
      if (!at) return [];
      const [x, y] = [at[0] * zoom + left, at[1] * zoom + top];
      return [{ x, y, d: `M${x} ${y}L${LEFT - 12} ${this.#top + this.#row * (n + 0.5)}H${LEFT + 1}` }];
    });
    const all = lines.map(({ d }) => d).join('');
    return svg`<g class="lines" fill="none" stroke-linejoin="round">
      <path d=${all} stroke="var(--card)" stroke-width="5" /><path d=${all} stroke="var(--ink)" stroke-width="1.6" />
      ${lines.map(({ x, y }) => svg`<circle cx=${x} cy=${y} r="4" fill="var(--ink)" stroke="var(--card)" stroke-width="2" />`)}</g>`;
  }

  /** Real text at its real size, so that it stays readable when the picture is small. */
  panel(): TemplateResult {
    const share = (value: number, of: number) => `${((value / of) * 100).toFixed(2)}%`;
    const edge = 8;
    const style = `left:${share(LEFT, WIDTH)};width:${share(RIGHT - LEFT, WIDTH)};top:${share(this.#top - edge, this.#height)};height:${share(this.#row * this.#rows.length + 2 * edge, this.#height)}`;
    return html`<ul class="parts" style=${style}>${this.#rows.map(({ name, says, state, left }) => html`
      <li class=${state}><span>${name}</span><b>${says}</b>
        ${left === undefined ? nothing : html`<i><i style="width:${Math.max(3, left * 100)}%"></i></i>`}</li>`)}</ul>`;
  }
}
