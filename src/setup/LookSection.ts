import { html, nothing, type TemplateResult } from 'lit';
import { MOST_ROOMS } from '../picture/cutaway/ZoneRooms.ts';
import { zonesIn, type Section, type Setup } from './Section.ts';

/** How the card looks. None of this is about the house, so it is saved beside it. */
export class LookSection implements Section {
  readonly icon = 'brush';
  readonly name = 'Look';
  readonly attention = false;
  readonly #setup: Setup;

  constructor(setup: Setup) {
    this.#setup = setup;
  }

  get #lines(): boolean {
    return this.#setup.draft.config.pattern_fill === true;
  }

  /** Whether the picture lists the zones because the owner wants it. */
  get #asList(): boolean {
    return zonesIn(this.#setup).length > 1 && this.#setup.draft.config.zones_as === 'list';
  }

  get summary(): string {
    return [this.#asList && 'Zones as a list', this.#lines && 'Lines in the chart'].filter(Boolean).join(' · ') || 'Standard';
  }

  render(): TemplateResult {
    const { draft, fields, change } = this.#setup;
    const zones = zonesIn(this.#setup).length;
    return html`${zones < 2 ? nothing : zones > MOST_ROOMS ? html`<p class="tip">With more than ${MOST_ROOMS} thermostats, the picture lists them.</p>` : fields.choice({
      label: 'Zones in the picture', value: draft.config.zones_as === 'list' ? 'list' : undefined, options: [['', 'A room for each'], ['list', 'A list']],
      change: (next) => change(draft.set(['zones_as'], next)),
    })}
    <label class="check"><input type="checkbox" .checked=${this.#lines} @change=${() => change(draft.set(['pattern_fill'], this.#lines ? undefined : true))} />
      <span>Lines in the chart<small>Heating leans one way, cooling the other and fan lies level, so that they can be told apart without colour.</small></span></label>`;
  }
}
