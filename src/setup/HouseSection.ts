import { html, nothing, type TemplateResult } from 'lit';
import { CUBIC_FOOT, TYPICAL, volumeOf } from '../model/Typical.ts';
import { ANYTHING } from './HeatingSection.ts';
import type { Section, Setup } from './Section.ts';

const number = (value: number) => Math.round(value).toLocaleString();

/** How big the house is. */
export class HouseSection implements Section {
  readonly icon = 'home';
  readonly name = 'House';
  readonly #setup: Setup;

  constructor(setup: Setup) {
    this.#setup = setup;
  }

  /** The volume in the owner's own unit. */
  get #volume(): string {
    const { draft, imperial } = this.#setup;
    const { value } = volumeOf(draft.house, imperial ? 'feet' : 'metres');
    return imperial ? `${number(value / CUBIC_FOOT)} ft³` : `${number(value)} m³`;
  }

  get #assumed(): boolean {
    return volumeOf(this.#setup.draft.house, 'metres').assumed;
  }

  get summary(): string {
    return this.#assumed ? `About ${this.#volume}, a typical house` : this.#volume;
  }

  get attention(): boolean {
    return (this.#setup.draft.house.extras ?? []).some(({ entity }) => !this.#setup.search.exists(entity));
  }

  render(): TemplateResult {
    const { draft, fields, imperial, change } = this.#setup;
    const { floor_area: area, ceiling_height: height, volume, extras = [] } = draft.house;
    const typical = TYPICAL.house[imperial ? 'feet' : 'metres'];
    const [square, long, cubic] = imperial ? ['ft²', 'ft', 'ft³'] : ['m²', 'm', 'm³'];
    const set = (key: string) => (value: unknown) => change(draft.set(['house', key], value));
    const works = volume ? '' : ` ${number(area ?? typical.area)} ${square} × ${height ?? typical.height} ${long} = ${this.#volume}.`;
    return html`
      <p class="tip">The size tells how often the house’s air has passed the filter.${works}${this.#assumed ? ' Until you enter yours, the card says “about”.' : ''}</p>
      <div class="pair">
        ${fields.number({ label: 'Floor area', value: area, unit: square!, typical: typical.area, change: set('floor_area') })}
        ${fields.number({ label: 'Ceiling height', value: height, unit: long!, typical: typical.height, change: set('ceiling_height') })}
      </div>
      <small>Count every floor that is heated or cooled.</small>
      ${volume && (area ?? height) !== undefined
        ? html`<div class="unused"><p class="tip">Not used, because the volume below is filled in.</p>
            <button type="button" class="add" @click=${() => set('volume')(undefined)}>Use floor area and height</button></div>`
        : nothing}
      ${fields.number({ label: 'Or the volume, if you know it', value: volume, unit: cubic!, change: set('volume'), ...(volume && { help: 'Used instead of the floor area and ceiling height.' }) })}
      ${fields.named({
        items: extras, label: 'Other sensors in the house', add: 'Add a sensor', filter: ANYTHING,
        help: 'Shown as they are in the details of the comfort row, and never judged.',
        change: (items) => change(draft.set(['house', 'extras'], items)),
      })}`;
  }
}
