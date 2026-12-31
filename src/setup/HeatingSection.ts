import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type { Equipment } from '../home-assistant/HomeSearch.ts';
import { EQUIPMENT } from '../home-assistant/KnownEntities.ts';
import { isKnownPart, PART_KINDS, type NamedEntity, type PartConfig, type SourceConfig, type SystemConfig, type ZoneConfig } from '../HvacCardConfig.ts';
import { Abbreviations, LONGEST } from '../model/Abbreviations.ts';
import type { UnitKind } from '../model/House.ts';
import { TYPICAL } from '../model/Typical.ts';
import type { Draft } from './Draft.ts';
import type { Filter, Offer } from './Fields.ts';
import { PART_NAME, partPicture } from './partPictures.ts';
import { count, inShort, zonesIn, type Section, type Setup } from './Section.ts';

const THERMOSTAT: Filter[] = [{ domain: 'climate' }];
const PERCENT: Filter[] = [{ domain: 'sensor', unit_of_measurement: '%' }];
/** A stage often comes from a sensor without a unit or a class, so everything from a known maker's thermostat fits too. */
const EFFORT: Filter[] = [
  { domain: 'sensor', unit_of_measurement: ['%', 'Hz', 'rpm', 'W', 'kW', 'A'] },
  { domain: 'sensor', device_class: 'enum' },
  ...Object.keys(EQUIPMENT).map((integration) => ({ domain: 'sensor', integration })),
];
const AIRFLOW: Filter[] = [{ domain: 'sensor', device_class: 'volume_flow_rate' }, { domain: 'sensor', unit_of_measurement: ['ft³/min', 'm³/h', '%'] }];
const RUNS: Filter[] = [{ domain: ['binary_sensor', 'humidifier', 'switch', 'fan'] }];
const PROBLEM: Filter[] = [{ domain: 'binary_sensor' }];
export const ANYTHING: Filter[] = [{ domain: ['sensor', 'binary_sensor'] }];

/** What a unit in a room can be made of. Anything else that was ticked before stays in sight. */
const UNIT_PARTS: Record<UnitKind, readonly PartConfig['type'][]> = {
  space_heater: ['electric_heater', 'burner', 'fan'],
  wall_unit: ['heat_pump', 'air_conditioner', 'fan', 'filter'],
};

const INSTEAD_OF: Partial<Record<PartConfig['type'], PartConfig['type']>> = { heat_pump: 'air_conditioner', air_conditioner: 'heat_pump' };

const thermostatsOf = (system: SystemConfig) => system.zones.map(({ entity }) => entity);
/** Whether it stands in the room of a zone that something else serves. */
const isGuest = ({ kind, zone, zones }: SystemConfig) => Boolean(kind && zone && zones.length === 1);
const withoutZones = ({ zones: _, ...rest }: SystemConfig) => JSON.stringify(rest);

/** The systems: which thermostats control them, what they are made of, and which sensors say how they are doing. */
export class HeatingSection implements Section {
  readonly icon = 'flame';
  readonly name = 'Heating and cooling';
  readonly #setup: Setup;
  /** A thermostat waiting for its owner to say whose equipment it runs. */
  readonly #asking: string | undefined;
  readonly #ask: (thermostat: string | undefined) => void;

  constructor(setup: Setup, asking: string | undefined, ask: (thermostat: string | undefined) => void) {
    this.#setup = setup;
    this.#asking = asking;
    this.#ask = ask;
  }

  get #systems(): SystemConfig[] {
    return this.#setup.draft.house.systems;
  }

  get summary(): string {
    const zones = this.#systems.flatMap(({ zones: own }) => own);
    if (!zones.length) return 'Choose a thermostat to begin';
    const parts = this.#systems.flatMap(({ parts: own }) => own ?? []);
    return `${inShort(zones.map((zone) => this.#nameOf(zone)), 2)}${parts.length ? ` · ${count(parts.length, 'part')}` : ''}`;
  }

  get attention(): boolean {
    const { search } = this.#setup;
    return !this.#systems.length || this.#systems.some(({ zones, parts = [], faults = [], extras = [] }) =>
      [...zones, ...faults, ...extras].some(({ entity }) => !search.exists(entity)) || parts.some((part) => sensorsIn(part).some((id) => !search.exists(id))));
  }

  render(): TemplateResult {
    const { search, fields } = this.#setup;
    const systems = this.#systems;
    const used = systems.flatMap(thermostatsOf);
    const offers = search.thermostats.filter(({ entity }) => !used.includes(entity) && entity !== this.#asking);
    return html`
      ${systems.map((system, n) => this.#system(system, n))}
      ${this.#asking ? this.#question(this.#asking) : nothing}
      <fieldset>
        <legend>${used.length ? 'More thermostats' : 'Which thermostat controls the heating or cooling?'}</legend>
        ${fields.offers(offers.map(({ entity, name, detail }): Offer => ({ name, detail, add: () => this.#add(entity) })))}
        ${keyed(`${used.length}${this.#asking}`, fields.entity({ label: used.length ? 'Add a thermostat' : 'Thermostat', filter: THERMOSTAT, change: (entity) => entity && !used.includes(entity) && this.#add(entity) }))}
      </fieldset>`;
  }

  #nameOf({ entity, name }: NamedEntity): string {
    return name ?? this.#setup.search.nameOf(entity);
  }

  /** Nothing in Home Assistant says whether two separate thermostats run the same equipment, so the owner is asked. */
  #add(entity: string): void {
    const { draft, search, change } = this.#setup;
    const at = this.#systems.findIndex((system) => thermostatsOf(system).some((id) => search.sameDevice(id, entity)));
    if (at >= 0) return change(draft.add(['house', 'systems', at, 'zones'], { entity }));
    if (this.#systems.length) return this.#ask(entity);
    change(draft.add(['house', 'systems'], search.system([entity])));
  }

  #question(entity: string): TemplateResult {
    const { draft, search, change } = this.#setup;
    const answer = (next: Draft) => {
      this.#ask(undefined);
      change(next);
    };
    const many = this.#systems.length > 1;
    return html`<div class="question" role="group" aria-label="A question about the new thermostat">
      <p><b>Does ${search.nameOf(entity)} run the same equipment?</b> Two thermostats on one furnace are two zones of it. A separate unit is a system of its own.</p>
      <div class="answers">
        ${this.#systems.map((system, n) => html`<button type="button" class="add" @click=${() => answer(draft.add(['house', 'systems', n, 'zones'], { entity }))}>
          ${many ? 'Same as' : 'Yes, the same as'} ${this.#nameOf(system.zones[0]!)}</button>`)}
        <button type="button" class="add" @click=${() => answer(draft.add(['house', 'systems'], search.system([entity])))}>No, its own equipment</button>
        <button type="button" class="plain" @click=${() => this.#ask(undefined)}>Don’t add it</button>
      </div></div>`;
  }

  #system(system: SystemConfig, n: number): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const path = ['house', 'systems', n] as const;
    const found = search.equipment(thermostatsOf(system));
    const parts = system.parts ?? [];
    const faults = system.faults ?? [];
    const known = new Set([...found.faults, ...faults].map(({ entity }) => entity));
    const problems = [
      ...found.faults.filter(({ entity }) => !faults.some((fault) => fault.entity === entity)).map((fault) => ({ ...fault, detail: search.nameOf(fault.entity), item: fault })),
      ...search.problems(thermostatsOf(system)).filter(({ entity }) => !known.has(entity)).map((candidate) => ({ ...candidate, item: { entity: candidate.entity } })),
    ];
    return html`<div class="system">
      ${this.#systems.length > 1 ? html`<h4>${system.name ?? inShort(system.zones.map((zone) => this.#nameOf(zone)), 2)}</h4>` : nothing}
      ${system.zones.map((zone, z) => this.#zone(system, n, zone, z))}
      ${this.#systems.length > 1 && system.zones.length > 1
        ? html`<div class="pair">${fields.text({ label: 'Name of this system', value: system.name, placeholder: inShort(system.zones.map((zone) => this.#nameOf(zone)), 2), change: (name) => change(draft.set([...path, 'name'], name)) })}
          ${system.name || system.abbreviation ? this.#abbreviation(path, system.abbreviation, n) : nothing}</div>`
        : nothing}
      ${this.#whatKind(system, path)}
      <fieldset>
        <legend>What does it have?</legend>
        ${parts.length && !found.tested ? html`<small>Ticked from what the thermostat’s integration says. This card was never tried with that integration, so please check.</small>` : nothing}
        ${system.kind ? nothing : this.#aboutHeat(parts, found)}
        <div class="tiles">${PART_KINDS.filter((kind) => !system.kind || UNIT_PARTS[system.kind].includes(kind) || parts.some(({ type }) => type === kind)).map((kind) => {
          const at = parts.findIndex(({ type }) => type === kind);
          // One unit outdoors either only cools or does both.
          const kept = parts.filter(({ type }) => type !== INSTEAD_OF[kind]);
          const add = () => draft.set([...path, 'parts'], [...kept, found.parts.find(({ type }) => type === kind) ?? { type: kind }]);
          return html`<label class="tile"><input type="checkbox" .checked=${at >= 0}
            @change=${() => change(at >= 0 ? draft.remove([...path, 'parts'], at) : add())} />
            ${partPicture(kind)}<span>${PART_NAME[kind]}</span></label>`;
        })}</div>
        ${this.#unused(parts, found, n)}
        <div class="parts">
      ${parts.map((part, p) => this.#part(part, found, [...path, 'parts', p]))}
      ${this.#folded('Faults it reports', faults, problems.length, fields.named({
        items: faults, label: 'Faults it reports', add: 'Add a fault sensor', filter: PROBLEM,
        help: 'When one of these turns on, the card puts it first.',
        offers: problems.map(({ name, detail, item }) => ({ name: name ?? '', detail, add: () => change(draft.add([...path, 'faults'], item)) })),
        change: (items) => change(draft.set([...path, 'faults'], items)),
      }))}
      ${this.#folded('Other sensors on it', system.extras ?? [], 0, fields.named({
        items: system.extras ?? [], label: 'Other sensors on it', add: 'Add a sensor', filter: ANYTHING,
        help: 'Shown as they are when you look at the equipment up close, such as a voltage or a pressure.',
        change: (items) => change(draft.set([...path, 'extras'], items)),
      }))}</div></fieldset>
    </div>`;
  }

  /** Whether it stands in the middle of the house or in a room, and then in which. */
  #whatKind({ kind, zone, zones: own }: SystemConfig, path: readonly (string | number)[]): TemplateResult {
    const { draft, fields, change } = this.#setup;
    const others = this.#systems.filter((system) => system.zones !== own && !isGuest(system)).flatMap(({ zones }) => zones);
    return html`<div class="pair">
      ${fields.choice({
        label: 'What kind of equipment is it?', value: kind,
        options: [['', 'A furnace or air handler with ducts'], ['space_heater', 'A heater standing in a room'], ['wall_unit', 'A unit on a room’s wall']],
        change: (next) => change(next ? draft.set([...path, 'kind'], next) : draft.set([...path, 'kind'], undefined).set([...path, 'zone'], undefined)),
      })}
      ${kind && own.length === 1 && others.length ? fields.choice({
        label: 'Which room is it in?', value: zone, change: (next) => change(draft.set([...path, 'zone'], next)),
        options: [['', 'A room of its own'], ...others.map((other): [string, string] => [other.entity, `One served by ${this.#nameOf(other)}`])],
      }) : nothing}</div>`;
  }

  /** Suggested from the name. The owner's own is kept even when another has the same, but not without a word. */
  #abbreviation(path: readonly (string | number)[], value: string | undefined, n: number, z?: number): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const all = Abbreviations.for(this.#systems, (entity) => search.nameOf(entity));
    const [suggestion, same] = [all.suggestion(n, z), all.sameAs(n, z)];
    return fields.text({
      label: 'Abbreviation', value: value === undefined ? undefined : String(value), longest: LONGEST, ...(suggestion && { placeholder: suggestion }),
      ...(same && { help: `${same} has the same one.` }), change: (next) => change(draft.set([...path, 'abbreviation'], next)),
    });
  }

  /** What the owner has to add because no thermostat says it for certain. */
  #aboutHeat(parts: readonly PartConfig[], { heat }: Equipment): TemplateResult | typeof nothing {
    const has = (...kinds: PartConfig['type'][]) => parts.some(({ type }) => kinds.includes(type));
    if (!heat) return nothing;
    if (has('heat_pump') && !has('burner', 'electric_heater'))
      return html`<small>If a furnace or electric heater helps the heat pump in the cold, tick it too. It is then shown as backup heat.</small>`;
    if (has('burner', 'electric_heater', 'heat_pump')) return nothing;
    return html`<small>The thermostat doesn’t say what heats your home. Tick the burner for a furnace on gas, propane or oil, or else the electric heater or heat pump. Boilers and radiators can’t be drawn yet.</small>`;
  }

  #folded(name: string, items: readonly NamedEntity[], found: number, list: TemplateResult): TemplateResult {
    const gone = items.some(({ entity }) => !this.#setup.search.exists(entity));
    const set = [items.length ? inShort(items.map((item) => this.#nameOf(item)), 2) : 'None', found ? `${found} more found` : ''].filter(Boolean).join(' · ');
    return html`<details class="part">
      <summary><span><b>${name}</b><small class=${gone ? 'warning' : ''}>${gone ? 'A sensor is gone' : set}</small></span></summary>
      <div class="inside titled">${list}</div></details>`;
  }

  #zone(system: SystemConfig, n: number, { entity, name, floor, abbreviation }: ZoneConfig, z: number): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const zones = ['house', 'systems', n, 'zones'] as const;
    return html`<div class="zone"><div class="pair">
      ${fields.entity({ label: 'Thermostat', filter: THERMOSTAT, value: entity, change: (next) => this.#replace(system, n, z, next) })}
      ${fields.text({ label: 'Called', value: name, placeholder: search.nameOf(entity), change: (next) => change(draft.set([...zones, z, 'name'], next)) })}</div>
      ${fields.remove(this.#nameOf({ entity, ...(name && { name }) }), () => change(system.zones.length > 1 ? draft.remove(zones, z) : draft.remove(['house', 'systems'], n)))}
      ${zonesIn(this.#setup).length > 1 ? html`<div class="pair">${this.#abbreviation([...zones, z], abbreviation, n, z)}
        ${draft.config.zones_as !== 'list' && !isGuest(system) ? fields.choice({ label: 'Where in the picture', value: floor, options: [['', 'By its name'], ['upper', 'Upstairs'], ['lower', 'Downstairs']], change: (next) => change(draft.set([...zones, z, 'floor'], next)) }) : nothing}</div>`
        : nothing}
    </div>`;
  }

  /** Another thermostat brings its own equipment along, unless the owner has already changed what the first one brought. */
  #replace(system: SystemConfig, n: number, z: number, entity: string | undefined): void {
    const { draft, search, change } = this.#setup;
    if (!entity || this.#systems.flatMap(thermostatsOf).includes(entity)) return;
    const untouched = withoutZones(system) === withoutZones(search.system(thermostatsOf(system)));
    if (system.zones.length === 1 && untouched) change(draft.set(['house', 'systems', n], search.system([entity])));
    else change(draft.set(['house', 'systems', n, 'zones', z], { entity }));
  }

  /** Sensors that certainly belong to a ticked part and are not used, such as one that came with an update. */
  #unused(parts: readonly PartConfig[], found: Equipment, n: number) {
    const { draft, search, fields, change } = this.#setup;
    const offers = parts.flatMap((part, p) => {
      const sure = found.parts.find(({ type }) => type === part.type);
      return Object.entries(sure ?? {}).flatMap(([key, value]): Offer[] =>
        SENSOR_KEYS.includes(key) && !(key in part)
          ? [{ name: search.nameOf(String(value)), detail: `For the ${PART_NAME[part.type].toLowerCase()}`, add: () => change(draft.set(['house', 'systems', n, 'parts', p, key], value)) }]
          : []);
    });
    return fields.offers(offers);
  }

  #part(part: PartConfig, found: Equipment, path: readonly (string | number)[]): TemplateResult {
    const { search } = this.#setup;
    if (!isKnownPart(part))
      return html`<p class="tip">“${(part as { type: string }).type}” is a part this card can’t explain yet. It is kept, and named when you look at the equipment up close.</p>`;
    const sensors = sensorsIn(part);
    const gone = sensors.some((id) => !search.exists(id));
    return html`<details class="part">
      <summary><span><b>${PART_NAME[part.type]}</b><small class=${gone ? 'warning' : ''}>${gone ? 'A sensor is gone' : sensors.length ? inShort(sensors.map((id) => search.nameOf(id)), 2) : 'No sensor'}</small></span></summary>
      <div class="inside">${this.#questions(part, found.parts.find(({ type }) => type === part.type), path)}</div>
    </details>`;
  }

  #questions(part: PartConfig, sure: PartConfig | undefined, path: readonly (string | number)[]): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const set = (key: string) => (value: unknown) => change(draft.set([...path, key], value));
    const instead = (key: string) => {
      const id = (sure as Record<string, unknown> | undefined)?.[key];
      return typeof id === 'string' ? id : undefined;
    };
    switch (part.type) {
      case 'burner':
      case 'electric_heater':
      case 'heat_pump':
      case 'air_conditioner':
        return this.#source(part, instead('effort'), set);
      case 'fan': {
        const unit = part.airflow ? search.unitOf(part.airflow) : undefined;
        const typical = unit === undefined ? undefined : TYPICAL.airflow[unit];
        return html`
          ${fields.entity({ label: 'Airflow', filter: AIRFLOW, value: part.airflow, instead: instead('airflow'), change: set('airflow'), help: 'With it the card counts how often the filter has cleaned the house’s air.' })}
          ${part.airflow
            ? fields.number({ label: 'The most it moves', value: part.max_airflow, unit: unit === 'ft³/min' ? 'cfm' : (unit ?? ''), ...(typical !== undefined && { typical }), change: set('max_airflow'), help: 'Raised by itself once the blower has moved more.' })
            : nothing}`;
      }
      case 'humidifier':
        return html`
          ${fields.entity({ label: 'Shows whether it runs', filter: RUNS, value: part.entity, instead: instead('entity'), change: set('entity'), ...(part.entity && !search.saysWhenItRuns(part.entity) && { help: 'This one only says whether it may run, not when it does.' }) })}
          ${fields.entity({ label: 'Life left of its pad', filter: PERCENT, value: part.remaining, instead: instead('remaining'), change: set('remaining') })}`;
      default:
        return fields.entity({ label: 'Life left', filter: PERCENT, value: part.remaining, instead: instead('remaining'), change: set('remaining'), help: 'In percent. The card says when it is due.' });
    }
  }

  #source({ speeds, effort, max_effort: most, effort_when_unreported: unreported }: SourceConfig, instead: string | undefined, set: (key: string) => (value: unknown) => void): TemplateResult {
    const { fields, search } = this.#setup;
    const unit = effort ? search.unitOf(effort) : undefined;
    return html`
      ${fields.choice({
        label: 'How many speeds does it have?', value: speeds, change: set('speeds'),
        options: [['', 'I don’t know'], ['one', 'One: on or off'], ['two', 'Two: low and high'], ['many', 'Many: it adjusts itself']],
        help: 'Its label or manual says single-stage, two-stage, or modulating or variable.',
      })}
      ${speeds === 'one' ? nothing : fields.entity({ label: 'How hard it works', filter: EFFORT, value: effort, instead, change: set('effort'), help: 'A sensor in percent, or one that says low and high.' })}
      ${speeds !== 'one' && unit && unit !== '%'
        ? fields.number({ label: 'The most it reaches', value: most, unit, change: set('max_effort'), help: 'Without it the card can’t tell low from high.' })
        : nothing}
      ${speeds === 'two' || speeds === 'many' || unreported !== undefined
        ? fields.number({ label: 'When it gives no number, count it as', value: unreported, unit: '%', typical: (speeds ? TYPICAL.effort[speeds] : 1) * 100, change: set('effort_when_unreported') })
        : nothing}`;
  }
}

const SENSOR_KEYS = ['effort', 'airflow', 'remaining', 'entity'];
const sensorsIn = (part: PartConfig): string[] => Object.entries(part).flatMap(([key, value]) => (SENSOR_KEYS.includes(key) ? [String(value)] : []));

