import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { live } from 'lit/directives/live.js';
import type { HomeSearch } from '../home-assistant/HomeSearch.ts';
import type { HassEntity, HomeAssistant } from '../home-assistant/types.ts';
import { isEntity, type NamedEntity } from '../HvacCardConfig.ts';
import { icon } from '../view/icons.ts';

/** Which entities a picker offers, in the form Home Assistant's pickers take. */
export interface Filter {
  domain: string | string[];
  device_class?: string | string[];
  unit_of_measurement?: string | string[];
  integration?: string;
}

export interface EntityOptions {
  label: string;
  filter: Filter[];
  value?: string | undefined;
  help?: string;
  /** Offered when the chosen entity is gone. */
  instead?: string | undefined;
  change: (entity: string | undefined) => void;
}

export interface Offer {
  name: string;
  detail: string;
  add: () => void;
}

const selectors = new Map<string, object>();
/** The same object for the same question, because a picker starts over when it is handed another. */
const selectorFor = (filter: Filter[], multiple: boolean): object => {
  const key = JSON.stringify([filter, multiple]);
  if (!selectors.has(key)) selectors.set(key, { entity: { filter, ...(multiple && { multiple }) } });
  return selectors.get(key)!;
};

const oneOf = (allowed: string | string[] | undefined, value: unknown) => allowed === undefined || [allowed].flat().includes(String(value));
const fits = ({ entity_id: id, attributes }: HassEntity, filter: Filter[]) =>
  // A state does not say which integration it is from. The picker knows, the text box only suggests less.
  filter.some((f) => !f.integration && oneOf(f.domain, id.split('.')[0]) && oneOf(f.device_class, attributes.device_class) && oneOf(f.unit_of_measurement, attributes.unit_of_measurement));

/** More offers than this are folded away, so that a home full of window sensors stays readable. */
const OFFERED = 5;

/** The questions the dialog can ask. Entities are asked for with Home Assistant's own picker when there is one. */
export class Fields {
  readonly #hass: HomeAssistant;
  readonly #search: HomeSearch;
  readonly #hasPicker: boolean;
  #lists = 0;

  constructor(hass: HomeAssistant, search: HomeSearch, hasPicker: boolean) {
    this.#hass = hass;
    this.#search = search;
    this.#hasPicker = hasPicker;
  }

  entity({ label, filter, value, help, instead, change }: EntityOptions): TemplateResult {
    const given = (entity: unknown) => {
      const next = typeof entity === 'string' && entity ? entity : undefined;
      if (next !== value) change(next);
    };
    return html`<div class="field">
      ${this.#hasPicker
        ? html`<ha-selector .hass=${this.#hass} .label=${label} .required=${false} .selector=${selectorFor(filter, false)} .value=${value}
            @value-changed=${(event: CustomEvent) => { event.stopPropagation(); given(event.detail.value); }}></ha-selector>`
        : this.#typed(label, filter, value, given)}
      ${help ? html`<small>${help}</small>` : nothing}
      ${value && !this.#search.exists(value) ? this.#gone(value, instead, change) : nothing}
    </div>`;
  }

  /** Several sensors for one reading. */
  entities({ label, filter, values, help, change }: Omit<EntityOptions, 'value' | 'change' | 'instead'> & { values: string[]; change: (entities: string[]) => void }): TemplateResult {
    const gone = values.filter((id) => !this.#search.exists(id));
    return html`<div class="field">
      ${this.#hasPicker
        ? html`<ha-selector .hass=${this.#hass} .label=${label} .required=${false} .selector=${selectorFor(filter, true)} .value=${values}
            @value-changed=${(event: CustomEvent) => { event.stopPropagation(); change(((event.detail.value as string[] | undefined) ?? []).filter(Boolean)); }}></ha-selector>`
        : html`${values.map((value, n) => this.#typed(n ? `${label}, ${n + 1}` : label, filter, value, (next) => change(next ? values.with(n, next) : values.filter((_, i) => i !== n))))}
          ${keyed(values.length, this.#typed(values.length ? `${label}, another` : label, filter, undefined, (next) => next && change([...values, next])))}`}
      ${help ? html`<small>${help}</small>` : nothing}
      ${gone.map((id) => this.#gone(id, undefined, () => change(values.filter((value) => value !== id))))}
    </div>`;
  }

  number({ label, value, unit, typical, help, change }: { label: string; value: number | undefined; unit: string; typical?: number; help?: string; change: (value: number | undefined) => void }): TemplateResult {
    return html`<label class="field">
      <span>${label}</span>
      <span class="entry"><input type="number" inputmode="decimal" min="0" step="any" .value=${live(value === undefined ? '' : String(value))}
        placeholder=${typical === undefined ? '' : `${typical}, assumed`}
        @change=${({ target }: Event) => {
          const { valueAsNumber: entered, value: text } = target as HTMLInputElement;
          // Zero and below mean nothing here. The box then goes back to what was saved.
          if (text === '' || entered > 0) change(text === '' ? undefined : entered);
          else (target as HTMLInputElement).value = value === undefined ? '' : String(value);
        }} /><i>${unit}</i></span>
      ${help ? html`<small>${help}</small>` : nothing}
    </label>`;
  }

  text({ label, value, placeholder, longest, help, change }: { label: string; value: string | undefined; placeholder?: string; longest?: number; help?: string; change: (value: string | undefined) => void }): TemplateResult {
    return html`<label class="field"><span>${label}</span>
      <input type="text" .value=${live(value ?? '')} placeholder=${placeholder ?? ''} maxlength=${longest ?? nothing} @change=${({ target }: Event) => change((target as HTMLInputElement).value.trim() || undefined)} />
      ${help ? html`<small>${help}</small>` : nothing}</label>`;
  }

  choice<T extends string>({ label, value, options, help, change }: { label: string; value: T | undefined; options: [value: T | '', words: string][]; help?: string; change: (value: T | undefined) => void }): TemplateResult {
    return html`<label class="field"><span>${label}</span>
      <select @change=${({ target }: Event) => change(((target as HTMLSelectElement).value || undefined) as T | undefined)}>
        ${options.map(([key, words]) => html`<option value=${key} .selected=${live(key === (value ?? ''))}>${words}</option>`)}
      </select>
      ${help ? html`<small>${help}</small>` : nothing}</label>`;
  }

  /** A list of entities, each with the name the card gives it. */
  named({ items, label, add, filter, offers = [], help, more, change }: {
    items: readonly NamedEntity[];
    /** What the list is of, and the words on the box that adds one. */
    label: string;
    add: string;
    filter: Filter[];
    offers?: Offer[];
    help?: string;
    /** What else to ask about one of them. */
    more?: (n: number) => TemplateResult;
    change: (items: NamedEntity[]) => void;
  }): TemplateResult {
    const rename = (n: number, name: string | undefined) => {
      const { name: _, ...item } = items[n]!;
      change(items.with(n, name ? { ...item, name } : item));
    };
    return html`<fieldset>
      <legend>${label}</legend>
      ${help ? html`<small>${help}</small>` : nothing}
      ${items.map(({ entity, name }, n) => html`<div class="item">
        <input type="text" aria-label=${`Name of ${entity}`} .value=${live(name ?? '')} placeholder=${this.#search.nameOf(entity)}
          @change=${({ target }: Event) => rename(n, (target as HTMLInputElement).value.trim() || undefined)} />
        ${this.remove(name ?? this.#search.nameOf(entity), () => change(items.filter((_, i) => i !== n)))}
        ${this.#search.exists(entity) ? html`<small>${entity}</small>` : this.#gone(entity)}
        ${more?.(n) ?? nothing}
      </div>`)}
      ${this.offers(offers)}
      ${keyed(items.length, this.entity({ label: add, filter, change: (entity) => entity && !items.some((item) => item.entity === entity) && change([...items, { entity }]) }))}
    </fieldset>`;
  }

  /** Things found in the home that the owner may want. */
  offers(offers: Offer[]): TemplateResult | typeof nothing {
    if (!offers.length) return nothing;
    const row = ({ name, detail, add }: Offer) => html`<div class="offer">
      <span><b>${name}</b>${detail ? html`<small>${detail}</small>` : nothing}</span>
      <button type="button" class="add" @click=${add}>${icon('add', 18)}Add<span class="unseen"> ${name}</span></button></div>`;
    const [first, more] = [offers.slice(0, OFFERED), offers.slice(OFFERED)];
    return html`<div class="offers"><p>Found in your home</p>${first.map(row)}
      ${more.length ? html`<details><summary>${more.length} more</summary>${more.map(row)}</details>` : nothing}</div>`;
  }

  remove(what: string, act: () => void): TemplateResult {
    return html`<button type="button" class="remove" title="Remove" aria-label=${`Remove ${what}`} @click=${act}>${icon('remove', 20)}</button>`;
  }

  /** A box to type an entity in, for a Home Assistant whose picker did not come. It suggests what fits. */
  #typed(label: string, filter: Filter[], value: string | undefined, change: (entity: string | undefined) => void): TemplateResult {
    const list = `fits-${this.#lists++}`;
    const fitting = Object.values(this.#hass.states).filter((entity): entity is HassEntity => entity !== undefined && fits(entity, filter));
    return html`<label><span>${label}</span>
      <input type="text" list=${list} autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Choose or type an entity" .value=${live(value ?? '')}
        @change=${({ target }: Event) => {
          const input = target as HTMLInputElement;
          const text = input.value.trim();
          input.setCustomValidity(text && !isEntity(text) ? 'An entity looks like sensor.bedroom_temperature.' : '');
          if (input.reportValidity()) change(text || undefined);
        }} /></label>
      <datalist id=${list}>${fitting.map(({ entity_id: id }) => html`<option value=${id}>${this.#search.nameOf(id)}</option>`)}</datalist>`;
  }

  #gone(entity: string, instead?: string, change?: (entity: string | undefined) => void): TemplateResult {
    return html`<p class="gone">${icon('warning', 18)}<span>${entity} is no longer in Home Assistant, so the card treats it as unknown.</span>
      ${instead && change ? html`<button type="button" class="add" @click=${() => change(instead)}>Use ${this.#search.nameOf(instead)}</button>` : nothing}
      ${!instead && change ? html`<button type="button" class="add" @click=${() => change(undefined)}>Remove</button>` : nothing}</p>`;
  }
}
