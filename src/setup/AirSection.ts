import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type { OutdoorAirConfig } from '../HvacCardConfig.ts';
import { POLLUTANTS } from '../home-assistant/KnownEntities.ts';
import type { Filter } from './Fields.ts';
import { count, zonesIn, type Section, type Setup } from './Section.ts';

const OUTDOOR: Filter[] = [{ domain: 'sensor', device_class: ['aqi', 'pm25', ...POLLUTANTS] }];
const OPENING: Filter[] = [{ domain: 'binary_sensor', device_class: ['window', 'door', 'opening', 'garage_door'] }, { domain: 'cover' }];
const EXHAUST: Filter[] = [{ domain: ['fan', 'switch', 'binary_sensor'] }];

/** What helps or harms the air indoors, apart from the filter: the air outdoors, and the ways in and out. */
export class AirSection implements Section {
  readonly icon = 'air';
  readonly name = 'Air';
  readonly #setup: Setup;

  constructor(setup: Setup) {
    this.#setup = setup;
  }

  get #all() {
    const { outdoor_air: outdoors = [], openings = [], exhaust_fans: fans = [] } = this.#setup.draft.house;
    return { outdoors, openings, fans };
  }

  get summary(): string {
    const { outdoors, openings, fans } = this.#all;
    const set = [outdoors.length && 'Outdoor air', openings.length && count(openings.length, 'opening'), fans.length && count(fans.length, 'exhaust fan')].filter(Boolean);
    // Another outdoor sensor adds nothing once there is one.
    const found = (outdoors.length ? 0 : this.#airFound.length) + this.#openingsFound.length + this.#fansFound.length;
    if (set.length) return [...set, found && `${found} more found`].filter(Boolean).join(' · ');
    return found ? `Nothing yet, ${found} found in your home` : 'Nothing yet';
  }

  get attention(): boolean {
    const { outdoors, openings, fans } = this.#all;
    return [...outdoors, ...openings, ...fans].some(({ entity }) => !this.#setup.search.exists(entity));
  }

  get #airFound() {
    const { outdoors } = this.#all;
    return this.#setup.search.outdoorAir.filter(({ entity }) => !outdoors.some((air) => air.entity === entity));
  }

  get #openingsFound() {
    const { openings } = this.#all;
    return this.#setup.search.openings.filter(({ entity }) => !openings.some((opening) => opening.entity === entity));
  }

  get #fansFound() {
    const { fans } = this.#all;
    return this.#setup.search.exhaustFans.filter(({ entity }) => !fans.some((fan) => fan.entity === entity));
  }

  render(): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const { outdoors, openings, fans } = this.#all;
    const zones = zonesIn(this.#setup);
    const add = (key: string, item: object) => change(draft.add(['house', key], item));
    const withScale = (entity: string): OutdoorAirConfig => {
      const scale = search.scaleOf(entity);
      return { entity, ...(scale && { scale }) };
    };
    return html`
      <p class="tip">Sensors for the air inside belong to a room. Add them under Rooms.</p>
      <fieldset>
        <legend>Air outside</legend>
        <small>With it the card can warn when a window lets in smoke.</small>
        ${outdoors.map((air, n) => this.#outdoors(air, n))}
        ${outdoors.length > 1 ? html`<small>The US index stands for the air outside. The others are shown when the air row is open.</small>` : nothing}
        ${fields.offers(this.#airFound.map(({ entity, name, detail }) => ({ name, detail, add: () => add('outdoor_air', withScale(entity)) })))}
        ${keyed(outdoors.length, fields.entity({ label: 'Add an outdoor sensor', filter: OUTDOOR, change: (entity) => entity && !outdoors.some((air) => air.entity === entity) && add('outdoor_air', withScale(entity)) }))}
      </fieldset>
      ${fields.named({
        items: openings, label: 'Windows and doors', add: 'Add a window or door', filter: OPENING,
        help: 'Only those that lead outdoors.',
        offers: this.#openingsFound.map(({ entity, name, detail }) => ({ name, detail, add: () => add('openings', { entity }) })),
        ...(zones.length > 1 && {
          more: (n: number) => fields.choice({
            label: 'In whose rooms?', value: openings[n]!.zone, options: [['', 'Not said'], ...zones],
            change: (next) => change(draft.set(['house', 'openings', n, 'zone'], next)),
          }),
        }),
        change: (items) => change(draft.set(['house', 'openings'], items)),
      })}
      ${fields.named({
        items: fans, label: 'Exhaust fans', add: 'Add a fan', filter: EXHAUST,
        help: 'Only those that blow air outdoors. A hood that filters the air and gives it back doesn’t count.',
        offers: this.#fansFound.map(({ entity, name, detail }) => ({ name, detail, add: () => add('exhaust_fans', { entity }) })),
        change: (items) => change(draft.set(['house', 'exhaust_fans'], items)),
      })}`;
  }

  #outdoors({ entity, scale }: OutdoorAirConfig, n: number): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const path = ['house', 'outdoor_air', n] as const;
    return html`<div class="zone"><div class="pair">
      ${fields.entity({
        label: 'Sensor', filter: OUTDOOR, value: entity,
        change: (next) => {
          const known = next && search.scaleOf(next);
          change(next ? draft.set(path, { entity: next, ...(known && { scale: known }) }) : draft.remove(['house', 'outdoor_air'], n));
        },
      })}
      ${search.isPollutant(entity) ? nothing : fields.choice({
        label: 'What does it measure?', value: scale, change: (next) => change(draft.set([...path, 'scale'], next)),
        options: [['us_aqi', 'US air quality index'], ['pm25', 'Fine particles, in µg/m³'], ['', 'Something else']],
        ...(!scale && { help: 'The card shows its number without saying good or bad, because some indexes run the other way.' }),
      })}</div>
      ${fields.remove(search.nameOf(entity), () => change(draft.remove(['house', 'outdoor_air'], n)))}
    </div>`;
  }
}
