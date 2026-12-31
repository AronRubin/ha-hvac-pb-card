import { html, type TemplateResult } from 'lit';
import type { Section, Setup } from './Section.ts';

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

  get summary(): string {
    return this.#lines ? 'Lines in the chart' : 'Standard';
  }

  render(): TemplateResult {
    const { draft, change } = this.#setup;
    return html`<label class="check"><input type="checkbox" .checked=${this.#lines} @change=${() => change(draft.set(['pattern_fill'], this.#lines ? undefined : true))} />
      <span>Lines in the chart<small>Heating leans one way, cooling the other and fan lies level, so that they can be told apart without colour.</small></span></label>`;
  }
}
