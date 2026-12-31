import { html, nothing, type TemplateResult } from 'lit';
import { icon } from '../../view/icons.ts';
import { widthOf, type Labels } from '../../view/Labels.ts';
import type { UnitFacts, ZoneFacts } from '../FlowFacts.ts';
import { Airflow } from './Furnace.ts';

const MOST_ROWS = 5;

/** Every zone in one room as a list, for a house with many or an owner who prefers it. The light tells which get air. */
export class ZoneList {
  readonly #zones: readonly ZoneFacts[];
  readonly #more: number;
  readonly #units: readonly UnitFacts[];

  constructor(zones: readonly ZoneFacts[], units: readonly UnitFacts[]) {
    this.#units = units;
    const room = zones.length > MOST_ROWS ? MOST_ROWS - 1 : MOST_ROWS;
    const telling = (zone: ZoneFacts) => (zone.indoors ? Math.abs(zone.gap?.degrees ?? 0) * 2 : 1) + (zone.air ? 1 : 0);
    const shown = new Set(zones.toSorted((a, b) => telling(b) - telling(a)).slice(0, room));
    this.#zones = zones.filter((zone) => shown.has(zone));
    this.#more = zones.length - shown.size;
  }

  /** `width` is the picture's, in pixels. The magnifiers only work while `onLook` is given. */
  render(width: number, labels: Labels, onLook?: (id: string) => void): TemplateResult {
    const size = Math.min(21, Math.max(13, width * 0.037));
    return html`<div class="zone-list">
      ${this.#zones.map((zone) => {
        const { id, indoors = '?', gap, air } = zone;
        const units = this.#units.filter((unit) => unit.zone === id);
        const taken = size * 0.62 + width * 0.032 + widthOf(indoors, size) + (gap ? widthOf(gap.text, size * 0.82) + width * 0.012 : 0) + units.length * (24 + width * 0.016);
        return html`<p>
          <i class="lamp" style=${air ? `background:${Airflow.supply(air)};border-color:transparent` : ''}></i><span aria-hidden="true">${labels.zone(zone, width * 0.36 - taken, size)}</span>
          ${units.map((unit) => html`<button data-look=${unit.id} ?disabled=${!onLook} @click=${() => onLook?.(unit.id)}><span class="unseen">Look at ${unit.name} up close</span>${icon('zoom-in', 15)}</button>`)}
          <b aria-hidden="true" class=${gap ? (gap.cold ? 'cold' : 'warm') : ''}>${gap ? html`<small>${gap.text}</small>` : nothing}${indoors}</b></p>`;
      })}
      ${this.#more ? html`<p class="more" aria-hidden="true">and ${this.#more} more</p>` : nothing}</div>`;
  }
}
