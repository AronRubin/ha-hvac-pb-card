import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { HOUR, MINUTE } from './analysis/Runs.ts';
import { Story, type Section } from './analysis/Story.ts';
import { WeekLine } from './analysis/WeekLine.ts';
import type { Tone } from './FirstRead.ts';
import { Formats } from './Formats.ts';
import { HomeReader } from './home-assistant/HomeReader.ts';
import { HomeSearch } from './home-assistant/HomeSearch.ts';
import { PastStates } from './home-assistant/PastStates.ts';
import type { HomeAssistant } from './home-assistant/types.ts';
import { parseConfig, type HvacCardConfig } from './HvacCardConfig.ts';
import type { ForecastHour } from './model/House.ts';
import { valueOf } from './model/Reading.ts';
import type { ZoneReadings } from './model/ZoneReadings.ts';
import { OnPurpose } from './OnPurpose.ts';
import { CutawayPicture, FURNACE } from './picture/CutawayPicture.ts';
import { cutawayStyles } from './picture/cutawayStyles.ts';
import { FlowFacts } from './picture/FlowFacts.ts';
import { styles } from './styles.ts';
import { AirRow } from './view/AirRow.ts';
import { ComfortRow } from './view/ComfortRow.ts';
import { DayChart } from './view/DayChart.ts';
import { renderFinding } from './view/FindingPanel.ts';
import { HumidityRow } from './view/HumidityRow.ts';
import { icon, type IconName } from './view/icons.ts';
import { Labels, widthOf } from './view/Labels.ts';
import { renderExtras, renderFact, renderRow, type Row } from './view/Row.ts';

const WEEK = 7 * 24 * HOUR;
/** The week's line moves slowly, and working it out is the heaviest thing the card does. */
const LINE_LASTS = 15 * MINUTE;
const RETRY = 5 * MINUTE;
/** Until the card has been measured. */
const USUAL_WIDTH = 440;

const TONE_ICON: Record<Tone, IconName | undefined> = {
  plain: undefined, ok: 'check', expected: 'info', warning: 'warning', fault: 'fault', unknown: 'question',
};

export class HvacCard extends LitElement {
  static override styles = [styles, cutawayStyles];
  static override properties = {
    hass: { attribute: false },
    now: { attribute: false },
    _config: { state: true },
    _width: { state: true },
    _forecast: { state: true },
    _past: { state: true },
    _toggled: { state: true },
    _seen: { state: true },
    _reading: { state: true },
    _tick: { state: true },
  };

  // `declare` keeps these from replacing the accessors Lit makes from `properties`.
  declare hass?: HomeAssistant;
  /** The clock. Replaced by the demo and the tests, which stand at a moment of their own. */
  declare now: () => number;
  declare _config?: HvacCardConfig;
  declare _width: number;
  declare _forecast: ForecastHour[];
  declare _past: 'waiting' | 'ready' | 'failed';
  declare _toggled: ReadonlyMap<Section, boolean>;
  /** The system or unit someone looks at up close, by its thermostat, until they step back. */
  declare _seen: string | undefined;
  declare _reading: number | undefined;
  declare _tick: number;

  readonly #states = new PastStates();
  readonly #onPurpose = new OnPurpose();
  readonly #size = new ResizeObserver(([entry]) => (this._width = Math.round(entry!.contentRect.width)));
  readonly #sight = new IntersectionObserver(([entry]) => this.toggleAttribute('unseen', !entry!.isIntersecting));
  #tracked: string[] = [];
  /** One for each system. */
  #lines?: { values: WeekLine[]; at: number };
  #timer?: ReturnType<typeof setInterval>;
  #loadedAt = 0;
  /** Counts the times the card started over, so that a late answer to an earlier start is dropped. */
  #start = 0;
  #stopForecast?: () => void;

  constructor() {
    super();
    this.now = Date.now;
    this._width = 0;
    this._forecast = [];
    this._past = 'waiting';
    this._toggled = new Map();
    this._tick = 0;
  }

  /** Where someone starts who adds the card: the likeliest thermostat, with everything that certainly belongs to it. */
  static getStubConfig(hass: HomeAssistant): Omit<HvacCardConfig, 'type'> {
    return { house: new HomeSearch(hass).house() };
  }

  /** The dialog in which an owner describes the house (docs/setup.md). */
  static getConfigElement(): HTMLElement {
    return document.createElement('hvac-card-editor');
  }

  setConfig(config: unknown): void {
    const before = this._config && [this._config.house.weather, ...this.#tracked].join();
    this._config = parseConfig(config);
    const { attributes, states, airOnly } = HomeReader.entities(this._config.house);
    this.#tracked = [...attributes, ...states, ...airOnly];
    this.#lines = undefined;
    // While someone sets the card up it is handed new settings again and again. Only other sensors need another past.
    if (before !== [this._config.house.weather, ...this.#tracked].join() && this.isConnected && this.hass) this.#begin();
  }

  getCardSize(): number {
    return 12;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#size.observe(this);
    this.#sight.observe(this);
    this.#timer = setInterval(() => this.#minute(), MINUTE);
    if (this.hass && this._config) this.#begin();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#size.disconnect();
    this.#sight.disconnect();
    clearInterval(this.#timer);
    this.#start++;
    this.#stopForecast?.();
    this.#stopForecast = undefined;
  }

  /** Home Assistant hands over a new `hass` for every change in the house, and most have nothing to do with this card. */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.size > 1 || !changed.has('hass')) return true;
    const before = changed.get('hass') as HomeAssistant | undefined;
    const { hass } = this;
    if (!before || !hass) return true;
    return (
      before.themes?.darkMode !== hass.themes?.darkMode ||
      before.locale !== hass.locale ||
      before.connected !== hass.connected ||
      this.#tracked.some((id) => before.states[id] !== hass.states[id])
    );
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (!changed.has('hass') || !this.hass) return;
    const before = changed.get('hass') as HomeAssistant | undefined;
    this.toggleAttribute('dark', this.hass.themes?.darkMode === true);
    if ((!before && this._config) || (before?.connected === false && this.hass.connected !== false)) this.#begin();
    else if (this._past === 'ready') this.#states.follow(this.hass, this.#tracked);
  }

  protected override render() {
    if (!this.hass || !this._config) return nothing;
    if (!this._config.house.systems.length)
      return html`<ha-card><p class="empty">${icon('dial', 26)}Choose a thermostat in this card’s settings, and it will show what your heating and cooling are doing.</p></ha-card>`;
    const story = this.#story();
    const { firstRead, findings, humidity } = story;
    const toneIcon = TONE_ICON[firstRead.tone];
    const rows: [Section, Row][] = [['comfort', new ComfortRow(story)]];
    if (humidity) rows.push(['humidity', new HumidityRow(story)]);
    if (AirRow.hasSomething(story)) rows[story.air.urgent ? 'unshift' : 'push'](['air', new AirRow(story)]);
    const header = html`<header>
      <h2>${firstRead.headline}</h2>
      ${firstRead.verdict ? html`<span class="verdict ${firstRead.tone}">${toneIcon ? icon(toneIcon, 18) : nothing}${firstRead.verdict}</span>` : nothing}
    </header>`;
    const facts = new FlowFacts(story);
    const labels = new Labels();
    const width = this._width || USUAL_WIDTH;
    const unit = facts.units.find(({ id }) => id === this._seen);
    const closeUp = unit ? unit.id : this._seen && facts.statuses.length ? FURNACE : undefined;
    const look = (at: string | undefined) => void this.#look(at === FURNACE ? story.shown.system.id : at);
    // They come first, because the names of the thermostats explain the abbreviations in them.
    const picture = new CutawayPicture(facts, this._config.zones_as).render({ header, width, labels, closeUp, onLook: look });
    const chart = this._width ? this.#chart(story, labels) : nothing;
    return html`
      <ha-card>
        ${picture}
        ${closeUp ? html`${this.#whichEquipment(story, facts, unit?.id ?? story.shown.system.id)}${this.#besideTheParts(story, unit?.id)}` : nothing}
        ${findings.map((finding) => renderFinding(finding, this.#markOnPurpose))}
        ${this.#hold(story, labels)}
        ${this._width
          ? html`${chart}
            <div class="rows">${rows.map(([section, row]) => renderRow(row, {
              now: story.now, width: this._width - 2, open: this.#isOpen(story, section), reading: this._reading, toggle: () => this.#toggle(story, section),
            }))}</div>`
          : nothing}
      </ha-card>`;
  }

  #story(): Story {
    const hass = this.hass!;
    const now = this.now();
    const house = new HomeReader(hass, this.#states).house(this._config!.house, this.#onPurpose.has);
    if (this._past === 'ready' && (!this.#lines || now - this.#lines.at > LINE_LASTS))
      this.#lines = { values: house.systems.map((system) => new WeekLine(system, house.weather.temperatures, now)), at: now };
    const { language, time_format: clock, time_zone: zone } = hass.locale ?? {};
    const formats = new Formats({
      ...(language && clock !== 'system' && { language }),
      ...((clock === '12' || clock === '24') && { hour12: clock === '12' }),
      ...(zone === 'server' && hass.config.time_zone && { timeZone: hass.config.time_zone }),
    });
    return new Story(house, this._forecast, now, formats, { shown: this._seen, ...(this.#lines && { lines: this.#lines.values }) });
  }

  /**
   * Stepping back also lets the card choose again which equipment tells the most. The button that was pressed goes
   * away, so the one that undoes it takes over its focus.
   */
  async #look(at: string | undefined): Promise<void> {
    const before = this._seen;
    this._seen = at;
    await this.updateComplete;
    const all = [...this.renderRoot.querySelectorAll<HTMLElement>('[data-look]')];
    const target = at ? this.renderRoot.querySelector<HTMLElement>('.look.back') : (all.find(({ dataset }) => dataset.look === before) ?? all.find(({ dataset }) => dataset.look === FURNACE));
    target?.focus({ preventScroll: true });
  }

  /** Everything there is to look at up close, when there are several. */
  #whichEquipment({ systems }: Story, { units }: FlowFacts, seen: string) {
    const all = systems.flatMap(({ system: { id, name, parts, inRoom, zones } }) =>
      inRoom ? units.filter((unit) => zones.some((zone) => zone.id === unit.id)) : parts.size ? [{ id, name }] : []);
    if (all.length < 2) return nothing;
    return html`<div class="which" role="group" aria-label="Equipment to look at">${all.map(({ id, name }) => html`
      <button aria-pressed=${id === seen ? 'true' : 'false'} @click=${() => (this._seen = id)}>${name}</button>`)}</div>`;
  }

  /** What belongs to the equipment and has no place in the picture. */
  #besideTheParts({ shown, systems }: Story, unit: string | undefined) {
    const { system: { otherParts, extras } } = systems.find(({ system: { zones } }) => zones.some(({ id }) => id === unit)) ?? shown;
    if (!otherParts.length && !extras.length) return nothing;
    return html`<div class="detail beside">${otherParts.map((name) => renderFact('question', name, 'not explained yet'))}${renderExtras(extras)}</div>`;
  }

  /** What is being held and until when, and the one time ahead worth knowing. It opens the thermostat. */
  #hold({ zones, formats, reachesTarget, aheadMatters, turningPoint }: Story, labels: Labels) {
    const [{ id, target: held, preset, nextChange }] = zones as [ZoneReadings];
    const target = valueOf(held);
    const what = preset ? preset[0]!.toUpperCase() + preset.slice(1).replaceAll('_', ' ') : target ? 'Holding' : 'Thermostat';
    const soon = reachesTarget
      ? `${zones.length > 1 ? `${reachesTarget.zone.name} about` : 'About'} ${formats.degrees(reachesTarget.target)} by ${formats.time(reachesTarget.at)}`
      : aheadMatters && turningPoint && `${formats.degrees(turningPoint.temperature)} outside by ${formats.time(turningPoint.at)}`;
    if (zones.length > 1) return this.#holdEach(zones, formats, soon, labels);
    return html`<button class="hold" @click=${() => this.#openThermostat(id)}>
      ${icon('dial', 21)}
      <span class="unseen">Open the thermostat. </span>
      <span>${what}${target ? html` <b>${formats.range(target.low, target.high)}</b>` : nothing}
        ${target && nextChange !== undefined ? html`<span class="quiet">until ${formats.clock(nextChange)}</span>` : nothing}</span>
      ${soon ? html`<b class="soon">${soon}</b>` : nothing}
    </button>`;
  }

  /** One small button for each thermostat, because each opens its own. It also says what an abbreviation stands for. */
  #holdEach(zones: readonly ZoneReadings[], formats: Formats, soon: string | false | undefined, labels: Labels) {
    // Beside its value a name would be cut short on a phone. Then the value stands below it.
    const room = (this._width || USUAL_WIDTH) / 2 - 44;
    const tight = zones.some(({ id, name, target: held }) => {
      const target = valueOf(held);
      return widthOf(name, 15) + (labels.isShortened(id) ? 30 : 0) + widthOf(target ? formats.range(target.low, target.high) : 'no target', 15) > room;
    });
    return html`<div class="holds ${tight ? 'tight' : ''}" role="group" aria-label="Thermostats"><small aria-hidden="true">Holding</small>
      ${zones.map(({ id, name, short, target: held }) => {
        const target = valueOf(held);
        return html`<button @click=${() => this.#openThermostat(id)}><span class="unseen">Open the thermostat of </span>${labels.isShortened(id) ? html`<i class="short" aria-hidden="true">${short}</i>` : nothing}<span class="name">${name}</span>
          ${target ? html`<b><span class="unseen">holding </span>${formats.range(target.low, target.high)}</b>` : html`<span class="quiet">no target</span>`}</button>`;
      })}
      ${soon ? html`<b class="soon">${soon}</b>` : nothing}</div>`;
  }

  #chart(story: Story, labels: Labels) {
    if (this._past === 'failed') return html`<p class="note padded">Home Assistant did not give the history, so the past is not shown. Trying again soon.</p>`;
    return new DayChart(story, {
      width: this._width - 2,
      large: this.#isOpen(story, 'chart'),
      ready: this._past === 'ready',
      patterns: this._config!.pattern_fill === true,
      labels,
      ...(this._reading !== undefined && { reading: this._reading }),
      onResize: () => this.#toggle(story, 'chart'),
      onRead: (at) => (this._reading = at),
    }).render();
  }

  /** What the person chose stays until the card is opened again. Otherwise the most pressing things open. */
  #isOpen(story: Story, section: Section): boolean {
    return this._toggled.get(section) ?? story.comesForward.has(section);
  }

  #toggle(story: Story, section: Section): void {
    this._toggled = new Map(this._toggled).set(section, !this.#isOpen(story, section));
    this._reading = undefined;
  }

  #markOnPurpose = (openings: string[]): void => {
    for (const id of openings) {
      const opened = this.hass?.states[id]?.last_changed;
      if (opened) this.#onPurpose.mark(id, opened);
    }
    this._tick++;
  };

  /** Opens Home Assistant's own dialog, which has every control the thermostat offers. */
  #openThermostat(entityId: string): void {
    this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  #minute(): void {
    this._tick++;
    if (this._past === 'failed' && Date.now() - this.#loadedAt > RETRY) this.#begin();
    this.#states.trim(this.now() - WEEK - HOUR);
  }

  #begin(): void {
    const start = ++this.#start;
    if (!this._config!.house.systems.length) return;
    void this.#load(start);
    void this.#followForecast(start);
  }

  async #load(start: number): Promise<void> {
    const hass = this.hass!;
    const { attributes, states, airOnly } = HomeReader.entities(this._config!.house);
    const now = this.now();
    this.#loadedAt = Date.now();
    try {
      const past = await PastStates.fetch(hass, [
        { entities: attributes, from: now - WEEK, attributes: true },
        { entities: states, from: now - WEEK, attributes: false },
        // A humidifier says what it does in an attribute.
        { entities: airOnly, from: now - 24 * HOUR, attributes: true },
      ]);
      if (start !== this.#start) return;
      this.#states.replace(past);
      this.#states.follow(this.hass!, this.#tracked);
      this.#lines = undefined;
      this._past = 'ready';
    } catch (error) {
      if (start !== this.#start) return;
      console.warn('hvac-card: no history', error);
      if (this._past !== 'ready') this._past = 'failed';
    }
  }

  async #followForecast(start: number): Promise<void> {
    this.#stopForecast?.();
    this.#stopForecast = undefined;
    this._forecast = [];
    const { weather } = this._config!.house;
    if (!weather) return;
    try {
      const stop = await new HomeReader(this.hass!).followForecast(weather, (hours) => {
        if (start === this.#start) this._forecast = hours;
      });
      const quietly = () => void stop().catch(() => {});
      if (start === this.#start) this.#stopForecast = quietly;
      else quietly();
    } catch {
      // Not every weather source has an hourly forecast. The hours ahead then stay empty.
    }
  }
}
