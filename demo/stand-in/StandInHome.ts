import type { HassEntity, HomeAssistant } from '../../src/home-assistant/types.ts';
import type { Scenario } from '../scenarios/Scenario.ts';

const HOUR = 3_600_000;

// Home Assistant returns every update for these; for the rest, only updates that change the state.
const EVERY_UPDATE = new Set(['climate', 'device_tracker', 'humidifier', 'water_heater']);

interface CompressedState {
  s: string;
  a?: Record<string, unknown>;
  /** Last updated, in seconds. */
  lu: number;
  /** Last changed, in seconds. Left out when it equals `lu`. */
  lc?: number;
}

interface Update {
  state: string;
  attributes: Record<string, unknown>;
  updated: number;
  changed: number;
}

type Message = { type: string; [key: string]: unknown };

/**
 * Plays one Scenario as a `hass` object. Replies copy the shapes of Home Assistant 2026.12.
 * Anything not imitated yet is refused loudly, so the card never gets an answer the real one would not give.
 */
export class StandInHome implements HomeAssistant {
  readonly config: HomeAssistant['config'];
  readonly locale: NonNullable<HomeAssistant['locale']>;
  readonly themes: { darkMode: boolean };
  readonly connected = true;
  readonly states: Record<string, HassEntity>;
  readonly entities: NonNullable<HomeAssistant['entities']>;
  readonly devices: NonNullable<HomeAssistant['devices']>;
  readonly areas: NonNullable<HomeAssistant['areas']>;
  readonly connection: HomeAssistant['connection'];
  readonly scenario: Scenario;
  readonly #now: number;
  readonly #updates: Map<string, Update[]>;

  constructor(scenario: Scenario, { day = new Date(), dark = false }: { day?: Date; dark?: boolean } = {}) {
    const [hours = 0, minutes = 0] = scenario.clock.split(':').map(Number);
    this.scenario = scenario;
    this.#now = new Date(day).setHours(hours, minutes, 0, 0);
    this.config = { unit_system: { temperature: scenario.temperatureUnit, length: scenario.temperatureUnit === '°C' ? 'km' : 'mi' } };
    this.locale = { language: 'en', time_format: scenario.temperatureUnit === '°C' ? '24' : '12' };
    this.themes = { darkMode: dark };
    this.#updates = new Map(Object.keys(scenario.entities).map((id) => [id, this.#play(id)]));
    this.states = Object.fromEntries([...this.#updates].map(([id, updates]) => [id, toEntity(id, updates.at(-1)!)]));
    this.areas = Object.fromEntries(Object.entries(scenario.areas ?? {}).map(([id, name]) => [id, { area_id: id, name, temperature_entity_id: null, humidity_entity_id: null }]));
    this.devices = Object.fromEntries(Object.entries(scenario.devices ?? {}).map(([id, { name, maker = null, area = null }]) => [id, { id, name, name_by_user: null, manufacturer: maker, area_id: area }]));
    this.entities = Object.fromEntries(Object.entries(scenario.entities).map(([id, { origin }]) => [id, {
      entity_id: id,
      platform: origin?.platform ?? 'demo',
      ...(origin?.key && { translation_key: origin.key }),
      ...(origin?.device && { device_id: origin.device }),
      ...(origin?.area && { area_id: origin.area }),
      ...(origin?.category && { entity_category: origin.category }),
    }]));
    this.connection = { subscribeMessage: (callback, message) => this.#subscribe(callback, message) };
  }

  /** The moment the scenario stands at. */
  get now(): Date {
    return new Date(this.#now);
  }

  async callWS<T>(message: Message): Promise<T> {
    if (message.type === 'history/history_during_period') return this.#history(message) as T;
    throw refuse(message);
  }

  async #subscribe<T>(callback: (message: T) => void, message: Message): Promise<() => Promise<void>> {
    if (message.type !== 'weather/subscribe_forecast') throw refuse(message);
    const id = String(message.entity_id);
    if (!this.states[id]) throw { code: 'invalid_entity_id', message: `Weather entity not found: ${id}` };
    const hourly = this.scenario.forecast?.[id];
    if (message.forecast_type !== 'hourly' || !hourly)
      throw {
        code: 'forecast_not_supported',
        message: `The weather entity does not support forecast type: ${String(message.forecast_type)}`,
      };
    const forecast = hourly.map(([hoursAhead, temperature, condition]) => ({
      datetime: new Date(new Date(this.#now + hoursAhead * HOUR).setMinutes(0, 0, 0)).toISOString(),
      temperature,
      condition,
    }));
    let open = true;
    queueMicrotask(() => open && callback({ type: 'hourly', forecast } as T));
    return async () => {
      open = false;
    };
  }

  #play(id: string): Update[] {
    const { attributes, past } = this.scenario.entities[id]!;
    let changed = 0;
    let previous: string | undefined;
    return past.map(([hoursAgo, state, extra]) => {
      const updated = this.#now - hoursAgo * HOUR;
      if (state !== previous) changed = updated;
      previous = state;
      return { state, attributes: { ...attributes, ...extra }, updated, changed };
    });
  }

  #history(message: Message): Record<string, CompressedState[]> {
    const known = new Set([
      'type', 'start_time', 'end_time', 'entity_ids', 'no_attributes',
      'significant_changes_only', 'include_start_time_state',
    ]);
    const unknown = Object.keys(message).filter((key) => !known.has(key));
    if (unknown.length) throw new Error(`StandInHome does not imitate these history options yet: ${unknown.join(', ')}`);

    const start = Date.parse(String(message.start_time));
    if (Number.isNaN(start)) throw { code: 'invalid_start_time', message: 'Invalid start_time' };
    const end = message.end_time === undefined ? this.#now : Date.parse(String(message.end_time));
    if (Number.isNaN(end)) throw { code: 'invalid_end_time', message: 'Invalid end_time' };

    const result: Record<string, CompressedState[]> = {};
    for (const id of message.entity_ids as string[]) {
      const updates = this.#updates.get(id) ?? [];
      const everyUpdate = message.significant_changes_only === false || EVERY_UPDATE.has(id.split('.')[0]!);
      const compress = ({ state, attributes, updated, changed }: Update, at = updated): CompressedState => ({
        s: state,
        ...(!message.no_attributes && { a: attributes }),
        lu: at / 1000,
        ...(at === updated && changed !== updated && { lc: changed / 1000 }),
      });
      const rows = updates
        .filter((u) => u.updated > start && u.updated < end && (everyUpdate || u.updated === u.changed))
        .map((u) => compress(u));
      const before = updates.findLast((u) => u.updated <= start);
      if (before && message.include_start_time_state !== false) rows.unshift(compress(before, start));
      if (rows.length) result[id] = rows;
    }
    return result;
  }
}

const toEntity = (id: string, { state, attributes, updated, changed }: Update): HassEntity => ({
  entity_id: id,
  state,
  attributes,
  last_changed: new Date(changed).toISOString(),
  last_updated: new Date(updated).toISOString(),
});

/** Home Assistant's own answer when the companion integration is missing, or a plain error for our gaps. */
const refuse = ({ type }: Message): unknown =>
  type.startsWith('hvac_analyzer/')
    ? { code: 'unknown_command', message: 'Unknown command.' }
    : new Error(`StandInHome does not imitate ${type} yet`);
