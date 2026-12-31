import { LitElement, css, html, nothing, svg, type TemplateResult } from 'lit';
import type { PartKind } from '../../src/model/House.ts';
import { partPicture } from '../../src/setup/partPictures.ts';
import { setupStyles } from '../../src/setup/setupStyles.ts';
import { PLAIN, STARTS, ZONE_COUNTS, settle, toQuery, type Blueprint, type Heating, type Trouble, type Weather } from './Blueprint.ts';

type Flag = { [K in keyof Blueprint]: Blueprint[K] extends boolean ? K : never }[keyof Blueprint];
type Drawing = TemplateResult | ReturnType<typeof partPicture>;

const drawn = (inside: ReturnType<typeof svg>) => svg`<svg class="picture" viewBox="0 0 60 44" width="60" height="44" aria-hidden="true">${inside}</svg>`;
const NO_DUCTS = drawn(svg`<path d="M10 22 30 6l20 16M15 19v20h30V19" class="slot" /><path d="M23 29h14" class="slot" />`);
const SPACE_HEATER = drawn(svg`<rect x="19" y="3" width="22" height="35" rx="4" class="metal" /><rect x="23" y="8" width="14" height="20" rx="1.5" class="dark" />
  ${[12, 17, 22].map((y) => svg`<path d="M25 ${y}l2 2.500 2-5 2 5 2-5 2 2.500" class="wire" />`)}<path d="M17 40.500H43" class="slot" />`);
const WALL_UNIT = drawn(svg`<rect x="6" y="9" width="48" height="17" rx="4" class="metal" /><path d="M11 21.500H49" class="slot" />
  ${[17, 30, 43].map((x) => svg`<path d="M${x} 31c-2 3 2 4 0 7" class="slot" />`)}`);

const HEATING: [Heating, string, Drawing][] = [
  ['gas', 'Gas furnace', partPicture('burner')], ['electric', 'Electric furnace', partPicture('electric_heater')],
  ['heat_pump', 'Heat pump, backup heat', partPicture('heat_pump')], ['none', 'No ducts', NO_DUCTS],
];
const IN_THE_DUCTS: [Flag, string, PartKind][] = [
  ['cooling', 'Air conditioner', 'air_conditioner'], ['humidifier', 'Humidifier', 'humidifier'],
  ['uvLamp', 'UV lamp', 'uv_lamp'], ['electrostaticCell', 'Electrostatic cell', 'electrostatic_cell'],
];
const BESIDE_IT: [Flag, string, Drawing][] = [
  ['wallUnit', 'Wall unit', WALL_UNIT], ['spaceHeater', 'Space heater', SPACE_HEATER], ['addition', 'Second furnace', partPicture('burner')],
];
const WEATHER: [Weather, string][] = [['cold', 'Cold'], ['freezing', 'Bitter cold'], ['mild', 'Mild'], ['hot', 'Hot'], ['smoke', 'Smoke']];
const TROUBLE: [Trouble, string][] = [['none', 'None'], ['window', 'A window is open'], ['lockout', 'The equipment locked out'], ['silent', 'A thermostat went silent']];

/** The controls a visitor puts a house together with. Says `built` whenever something changed. */
export class HouseBuilder extends LitElement {
  static override properties = { blueprint: { attribute: false }, dark: { type: Boolean, reflect: true } };
  static override styles = [setupStyles, css`
    :host { gap: 28px; font-size: 16px; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
    legend { padding: 0; margin-bottom: 10px; font-size: 17px; font-weight: 500; }
    small { margin-top: 8px; font-size: 14px; }
    .tiles { grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); }
    input[type='radio'] { accent-color: var(--act); }
    .tile { padding: 14px 8px 10px; font-size: 14px; }
    .tile:has(:disabled) { cursor: default; }
    .tile:has(:disabled:not(:checked)) { opacity: 0.55; }
    .choices { display: flex; flex-wrap: wrap; gap: 8px; }
    .choice {
      display: grid; place-items: center; box-sizing: border-box; min-width: 44px; min-height: 44px; padding: 8px 14px;
      font: inherit; font-size: 15px; line-height: 1.2; color: var(--ink); background: none; border: 1px solid var(--line); border-radius: 22px; cursor: pointer;
    }
    .choice:hover:not(:has(:disabled)) { background: color-mix(in srgb, var(--ink) 4%, transparent); }
    .choice:is(:has(:checked), [aria-pressed='true']) { background: color-mix(in srgb, var(--act) 14%, transparent); border-color: var(--act); font-weight: 500; }
    .choice:is(:has(:focus-visible), :focus-visible) { outline: 2px solid var(--act); outline-offset: 2px; }
    .choice:has(:disabled) { opacity: 0.55; cursor: default; }
    .choice { position: relative; }
    .choice input { position: absolute; inset: 0; box-sizing: border-box; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
    .check { display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
    .check input { width: 20px; height: 20px; margin: 0; }
  `];

  declare blueprint: Blueprint;
  declare dark: boolean;

  constructor() {
    super();
    this.blueprint = PLAIN;
    this.dark = false;
  }

  protected override render(): TemplateResult {
    const { blueprint: chosen } = this;
    const house = settle(chosen);
    const ductless = house.heating === 'none';
    const now = toQuery(chosen);
    return html`
      <fieldset>
        <legend>Start from</legend>
        <div class="choices">${STARTS.map(({ name, blueprint }) => html`<button class="choice" type="button" aria-pressed=${String(toQuery(blueprint) === now)}
          @click=${() => this.#build(blueprint)}>${name}</button>`)}</div>
      </fieldset>
      <fieldset>
        <legend>What heats the house</legend>
        <div class="tiles">${HEATING.map(([value, name, picture]) => html`<label class="tile"><input type="radio" name="heating" .checked=${chosen.heating === value}
          @change=${() => this.#change({ heating: value })} />${picture}<span>${name}</span></label>`)}</div>
      </fieldset>
      <fieldset>
        <legend>What it works with</legend>
        <div class="tiles">${IN_THE_DUCTS.map(([key, name, kind]) => this.#tile(key, name, partPicture(kind), house, ductless || (key === 'cooling' && house.heating === 'heat_pump')))}</div>
        ${ductless ? html`<small>These sit in the ducts, so they need a furnace or heat pump.</small>`
          : house.heating === 'heat_pump' ? html`<small>A heat pump cools as well, so it takes the place of the air conditioner.</small>` : nothing}
      </fieldset>
      <fieldset>
        <legend>What else heats or cools</legend>
        <div class="tiles">${BESIDE_IT.map(([key, name, picture]) => this.#tile(key, name, picture, house, ductless && key === 'addition'))}</div>
        ${ductless && !chosen.wallUnit && !chosen.spaceHeater ? html`<small>Something has to heat the house, so it got wall units.</small>` : nothing}
      </fieldset>
      <fieldset>
        <legend>Zones, each with a thermostat</legend>
        <div class="choices">${ZONE_COUNTS.map((count) => this.#choice('zones', count, String(count), house.zones, ductless))}</div>
        <small>${ductless ? 'Without ducts, every unit has a thermostat of its own.' : house.zones > 4 ? 'More than four are shown as a list.' : 'Up to four are drawn as rooms.'}</small>
      </fieldset>
      <fieldset>
        <legend>Weather</legend>
        <div class="choices">${WEATHER.map(([value, name]) => this.#choice('weather', value, name, house.weather))}</div>
      </fieldset>
      <fieldset>
        <legend>Trouble</legend>
        <div class="choices">${TROUBLE.map(([value, name]) => this.#choice('trouble', value, name, house.trouble, ductless && value === 'lockout'))}</div>
      </fieldset>
      <label class="check"><input type="checkbox" .checked=${house.sensors} @change=${() => this.#change({ sensors: !chosen.sensors })} />
        <span>Sensors for the air in the rooms and outdoors</span></label>`;
  }

  #tile(key: Flag, name: string, picture: Drawing, house: Blueprint, fixed: boolean): TemplateResult {
    return html`<label class="tile"><input type="checkbox" .checked=${house[key]} ?disabled=${fixed}
      @change=${() => this.#change({ [key]: !house[key] })} />${picture}<span>${name}</span></label>`;
  }

  #choice<K extends 'zones' | 'weather' | 'trouble'>(key: K, value: Blueprint[K], name: string, now: Blueprint[K], fixed = false): TemplateResult {
    return html`<label class="choice"><input type="radio" name=${key} .checked=${now === value} ?disabled=${fixed} @change=${() => this.#change({ [key]: value })} />${name}</label>`;
  }

  #change(change: Partial<Blueprint>): void {
    this.#build({ ...this.blueprint, ...change });
  }

  #build(blueprint: Blueprint): void {
    this.blueprint = blueprint;
    this.dispatchEvent(new CustomEvent('built'));
  }
}

customElements.define('house-builder', HouseBuilder);
