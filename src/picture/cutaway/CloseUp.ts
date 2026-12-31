import { html, nothing, svg, type TemplateResult } from 'lit';
import type { PartStatus } from '../../analysis/PartStatus.ts';
import type { PartKind } from '../../model/House.ts';
import type { FlowFacts } from '../FlowFacts.ts';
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

/** The equipment seen from nearby: where the camera stands, and a panel that names every part with its value. */
export class CloseUp {
  /** The transform that brings the equipment near. */
  readonly camera: string;
  readonly #parts: PartStatus[];
  readonly #height: number;
  readonly #row: number;
  readonly #top: number;
  readonly #seen: (place: readonly [number, number]) => [number, number];

  constructor({ statuses }: FlowFacts, height: number) {
    const zoom = height / SEEN;
    const [x, y] = [90 - CENTRE_X * zoom, 2 - TOP * zoom];
    this.camera = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${zoom.toFixed(3)})`;
    this.#parts = statuses.toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    this.#height = height;
    this.#row = Math.min(TALLEST_ROW, (height - 28) / Math.max(1, this.#parts.length));
    this.#top = (height - this.#row * this.#parts.length) / 2;
    this.#seen = ([px, py]) => [px * zoom + x, py * zoom + y];
  }

  /** From each part to its row. Outlined, so that they show over anything. */
  lines(): Drawing {
    const lines = this.#parts.map(({ kind }, n) => {
      const [x, y] = this.#seen(PLACE[kind]);
      return { x, y, d: `M${x} ${y}L${LEFT - 12} ${this.#top + this.#row * (n + 0.5)}H${LEFT + 1}` };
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
    const style = `left:${share(LEFT, WIDTH)};width:${share(RIGHT - LEFT, WIDTH)};top:${share(this.#top - edge, this.#height)};height:${share(this.#row * this.#parts.length + 2 * edge, this.#height)}`;
    return html`<ul class="parts" style=${style}>${this.#parts.map(({ name, says, state, left }) => html`
      <li class=${state}><span>${name}</span><b>${says}</b>
        ${left === undefined ? nothing : html`<i><i style="width:${Math.max(3, left * 100)}%"></i></i>`}</li>`)}</ul>`;
  }
}
