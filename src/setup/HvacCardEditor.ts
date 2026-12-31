import { LitElement, html, type PropertyValues } from 'lit';
import { HomeSearch } from '../home-assistant/HomeSearch.ts';
import type { HomeAssistant } from '../home-assistant/types.ts';
import { parseConfig, VERSION, type HvacCardConfig } from '../HvacCardConfig.ts';
import { icon } from '../view/icons.ts';
import { AirSection } from './AirSection.ts';
import { Draft } from './Draft.ts';
import { Fields } from './Fields.ts';
import { HeatingSection } from './HeatingSection.ts';
import { HouseSection } from './HouseSection.ts';
import { LookSection } from './LookSection.ts';
import { loadPickers } from './pickers.ts';
import { RoomsSection } from './RoomsSection.ts';
import type { Section, Setup } from './Section.ts';
import { setupStyles } from './setupStyles.ts';
import { WeatherSection } from './WeatherSection.ts';

/** The dialog in which an owner describes the house. Home Assistant shows the card itself beside it. */
export class HvacCardEditor extends LitElement {
  static override styles = setupStyles;
  static override properties = {
    hass: { attribute: false },
    _draft: { state: true },
    _hasPicker: { state: true },
    _asking: { state: true },
  };

  declare hass?: HomeAssistant;
  declare _draft?: Draft;
  /** Undefined until Home Assistant has answered whether its pickers come. */
  declare _hasPicker: boolean | undefined;
  declare _asking: string | undefined;

  /** Refuses only what the card refuses too. Home Assistant then shows the message and the YAML. */
  setConfig(config: unknown): void {
    this._draft = new Draft(parseConfig(config));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void loadPickers().then((loaded) => (this._hasPicker = loaded));
  }

  /** Home Assistant hands over a new `hass` for every change in the house. Only other entities change what is asked. */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    const before = changed.get('hass') as HomeAssistant | undefined;
    if (changed.size > 1 || !before || !this.hass) return true;
    const { hass } = this;
    return before.entities !== hass.entities || before.devices !== hass.devices || before.areas !== hass.areas ||
      Object.keys(before.states).length !== Object.keys(hass.states).length;
  }

  protected override willUpdate(): void {
    this.toggleAttribute('dark', this.hass?.themes?.darkMode === true);
  }

  protected override render() {
    if (!this.hass || !this._draft || this._hasPicker === undefined) return html`<p class="tip" role="status">Looking through your home…</p>`;
    const search = new HomeSearch(this.hass);
    const setup: Setup = {
      draft: this._draft,
      search,
      fields: new Fields(this.hass, search, this._hasPicker),
      imperial: this.hass.config.unit_system.length === 'mi',
      change: (draft) => this.#save(draft),
    };
    const sections: Section[] = [
      new HeatingSection(setup, this._asking, (thermostat) => (this._asking = thermostat)),
      new RoomsSection(setup), new AirSection(setup), new WeatherSection(setup), new HouseSection(setup), new LookSection(setup),
    ];
    const start = !this._draft.house.systems.length;
    return sections.map((section, n) => html`<details class="section" ?open=${start && n === 0}>
      <summary>${icon(section.icon, 24)}<span><b>${section.name}</b><small>${section.summary}</small></span>${section.attention ? html`<span class="look" title="Needs a look">${icon('warning', 20)}<span class="unseen">Needs a look</span></span>` : ''}</summary>
      <div class="inside">${section.render()}</div>
    </details>`);
  }

  /** The one place where settings leave the dialog. With the companion integration, the house will go there instead. */
  #save(draft: Draft): void {
    this._draft = draft.house.version === undefined ? draft.set(['house', 'version'], VERSION) : draft;
    const { config }: { config: HvacCardConfig } = this._draft;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
  }
}
