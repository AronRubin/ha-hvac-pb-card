import { LitElement, css, html, nothing } from 'lit';
import { FirstRead } from './FirstRead.ts';
import { HomeReader } from './home-assistant/HomeReader.ts';
import type { HomeAssistant } from './home-assistant/types.ts';
import { parseConfig, type HvacCardConfig } from './HvacCardConfig.ts';
import { UNKNOWN } from './model/Reading.ts';

export class HvacCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  // `declare` keeps these from replacing the accessors Lit makes from `properties`.
  declare hass?: HomeAssistant;
  declare _config?: HvacCardConfig;

  /** A first guess when someone adds the card: the first thermostat, and the first weather entity. */
  static getStubConfig(_hass: HomeAssistant, entities: string[]): Omit<HvacCardConfig, 'type'> {
    const first = (domain: string) => entities.find((id) => id.startsWith(`${domain}.`));
    const weather = first('weather');
    return {
      ...(weather && { weather }),
      systems: [{ zones: [{ entity: first('climate') ?? 'climate.living_room' }] }],
    };
  }

  setConfig(config: unknown): void {
    this._config = parseConfig(config);
  }

  getCardSize(): number {
    return 2;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  protected override render() {
    const zone = this._config?.systems[0]?.zones[0];
    if (!this.hass || !zone) return nothing;
    const home = new HomeReader(this.hass);
    const weather = this._config?.weather;
    const read = new FirstRead(home.zone(zone.entity), weather ? home.outdoorTemperature(weather) : UNKNOWN);
    return html`
      <ha-card>
        <h2>${read.headline}</h2>
        ${read.sentence ? html`<p>${read.sentence}</p>` : nothing}
      </ha-card>
    `;
  }

  static override styles = css`
    ha-card {
      padding: 16px;
    }
    h2 {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 600;
      line-height: 1.3;
    }
    p {
      margin: 4px 0 0;
      color: var(--secondary-text-color);
    }
  `;
}
