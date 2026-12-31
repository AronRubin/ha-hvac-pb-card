import type { HvacCardConfig, PartConfig, RoomConfig, SourceConfig, SystemConfig, WearingPartConfig } from '../HvacCardConfig.ts';
import type { ForecastHour, House, Room, Switchable, SystemReadings, WearingPart, WeatherReadings } from '../model/House.ts';
import { UNKNOWN, type Reading } from '../model/Reading.ts';
import { Series } from '../model/Series.ts';
import type { Activity, Target, ZoneReadings } from '../model/ZoneReadings.ts';
import { PastStates } from './PastStates.ts';
import type { EntityMoment, HassEntity, HomeAssistant } from './types.ts';

const ACTIVITY: Record<string, Activity | undefined> = {
  heating: 'heating',
  preheating: 'heating',
  cooling: 'cooling',
  defrosting: 'defrosting',
  drying: 'drying',
  fan: 'fan',
  idle: 'resting',
  off: 'off',
};

const RUNNING: Record<string, boolean | undefined> = {
  on: true,
  humidifying: true,
  off: false,
  idle: false,
};

type Moment = Pick<EntityMoment, 'state' | 'attributes'>;

/**
 * The only place that turns Home Assistant's entities into Readings. Home Assistant is changing how cards
 * receive states, so everything else in the card works from Readings and never sees an entity.
 * The same rules read the present and the past, so the two can't disagree.
 */
export class HomeReader {
  readonly #hass: HomeAssistant;
  readonly #past: PastStates;
  readonly #unit: '°F' | '°C';

  constructor(hass: HomeAssistant, past = new PastStates()) {
    this.#hass = hass;
    this.#past = past;
    this.#unit = hass.config.unit_system.temperature === '°C' ? '°C' : '°F';
  }

  /** Every entity a configuration refers to, split by whether its readings are in its attributes. */
  static entities(config: HvacCardConfig): { attributes: string[]; states: string[]; airOnly: string[] } {
    const present = (ids: (string | undefined)[]) => [...new Set(ids.filter((id) => id !== undefined))];
    const parts = config.systems.flatMap((system) => system.parts ?? []);
    return {
      attributes: present([config.weather, ...config.systems.flatMap(({ zones }) => zones.map(({ entity }) => entity))]),
      states: present(
        parts.flatMap((part) => {
          if (part.type === 'burner' || part.type === 'air_conditioner') return [part.effort];
          return part.type === 'fan' ? [part.airflow] : [];
        }),
      ),
      airOnly: present([
        ...parts.filter(wearsOut).flatMap(({ entity, remaining }) => [entity, remaining]),
        ...config.systems.flatMap((system) => (system.faults ?? []).map(({ entity }) => entity)),
        ...(config.rooms ?? []).flatMap(({ temperature, humidity, particles, co2 }) => [temperature, humidity, particles, co2]),
        ...[...(config.outdoor_air ?? []), ...(config.openings ?? []), ...(config.exhaust_fans ?? [])].map(({ entity }) => entity),
      ]),
    };
  }

  house(config: HvacCardConfig, onPurpose: (entityId: string, since: string) => boolean = () => false): House {
    const { weather } = config;
    const sun = this.#sun();
    return {
      temperatureUnit: this.#unit,
      ...(config.volume !== undefined && { volume: config.volume }),
      weather: {
        temperature: weather ? this.outdoorTemperature(weather) : UNKNOWN,
        ...(weather && this.#reporting(weather) && { condition: this.#reporting(weather)!.state }),
        temperatures: weather ? this.#series(weather, (m) => this.#temperatureIn(m, 'temperature')) : new Series([]),
        ...(sun && { sun }),
      },
      outdoorAir: (config.outdoor_air ?? []).map(({ entity, scale }) => ({
        scale: scale ?? 'unknown',
        value: this.#number(entity),
        past: this.#series(entity, numberIn),
      })),
      rooms: (config.rooms ?? []).map((room) => this.#room(room)),
      openings: (config.openings ?? []).map(({ entity, name }) => ({
        id: entity,
        name: name ?? this.#name(entity),
        open: this.#read(entity, ({ state }) => (state === 'on' || state === 'open' ? true : state === 'off' || state === 'closed' ? false : undefined)),
        onPurpose: onPurpose(entity, this.#hass.states[entity]?.last_changed ?? ''),
      })),
      exhaustFans: (config.exhaust_fans ?? []).map(({ entity, name }) => this.#switchable(entity, name)),
      systems: config.systems.map((system) => this.#system(system)),
    };
  }

  /** A Zone as its climate entity reports it. Activity is never worked out from the mode. */
  zone(entityId: string): ZoneReadings {
    const attributes = this.#reporting(entityId)?.attributes;
    const preset = attributes?.preset_mode;
    const nextChange = minutesOfDay(attributes?.next_activity_time);
    const target = (moment: Moment) => this.#targetIn(moment);
    const temperature = (moment: Moment) => this.#temperatureIn(moment, 'current_temperature');
    const humidity = ({ attributes: a }: Moment) => (typeof a.current_humidity === 'number' ? a.current_humidity : undefined);
    return {
      id: entityId,
      name: this.#name(entityId),
      reporting: this.#reporting(entityId) !== undefined,
      activity: this.#read(entityId, activityIn),
      temperature: this.#read(entityId, temperature, this.#unit),
      humidity: this.#read(entityId, humidity, '%'),
      target: this.#read(entityId, target, this.#unit),
      ...(typeof preset === 'string' && preset !== 'none' && { preset }),
      ...(nextChange !== undefined && { nextChange }),
      activities: this.#series(entityId, activityIn),
      temperatures: this.#series(entityId, temperature),
      humidities: this.#series(entityId, humidity),
      targets: this.#series(entityId, target),
    };
  }

  /** The outdoor temperature from a weather entity. */
  outdoorTemperature(entityId: string): Reading<number> {
    return this.#read(entityId, (moment) => this.#temperatureIn(moment, 'temperature'), this.#unit);
  }

  /** Home Assistant works out where the sun stands from the home's position. */
  #sun(): WeatherReadings['sun'] {
    const { elevation, rising } = this.#hass.states['sun.sun']?.attributes ?? {};
    return typeof elevation === 'number' ? { elevation, rising: rising === true } : undefined;
  }

  /** Follows the hourly forecast. Returns a function that stops. */
  followForecast(entityId: string, tell: (hours: ForecastHour[]) => void): Promise<() => Promise<void>> {
    type Reply = { forecast: { datetime: string; temperature?: number | null; condition?: string | null }[] | null };
    return this.#hass.connection.subscribeMessage<Reply>(
      ({ forecast }) =>
        tell(
          (forecast ?? [])
            .filter((hour) => typeof hour.temperature === 'number')
            .map(({ datetime, temperature, condition }) => ({
              at: Date.parse(datetime),
              temperature: temperature!,
              ...(condition && { condition }),
            })),
        ),
      { type: 'weather/subscribe_forecast', entity_id: entityId, forecast_type: 'hourly' },
    );
  }

  #system(config: SystemConfig): SystemReadings {
    const parts = config.parts ?? [];
    const zones = config.zones.map(({ entity }) => this.zone(entity));
    const fan = parts.find((part) => part.type === 'fan');
    const airflows = fan?.airflow ? this.#series(fan.airflow, numberIn) : new Series<number>([]);
    const highest = Math.max(0, ...airflows.points.map(({ value }) => value ?? 0));
    const maxAirflow = fan?.max_airflow ?? (highest || undefined);
    const effort = (kind: SourceConfig['type'], activity: Activity) =>
      this.#effort(parts.filter(isSource).find(({ type }) => type === kind), zones[0]!, activity);
    const heat = effort('burner', 'heating');
    const cool = effort('air_conditioner', 'cooling');
    return {
      zones,
      parts: new Set(parts.map(({ type }) => type)),
      airflow: fan?.airflow ? this.#number(fan.airflow) : UNKNOWN,
      airflows,
      ...(maxAirflow !== undefined && { maxAirflow }),
      effort: { heat: heat.now, cool: cool.now },
      efforts: { heat: heat.past, cool: cool.past },
      effortsEstimated: { heat: heat.estimated, cool: cool.estimated },
      lives: new Map(
        parts.filter(wearsOut).map(({ type, remaining }): [WearingPart, Reading<number>] => [
          type,
          remaining ? this.#read(remaining, (m) => share(numberIn(m))) : UNKNOWN,
        ]),
      ),
      humidifiers: parts.flatMap((p) => (p.type === 'humidifier' && p.entity ? [this.#switchable(p.entity, 'Humidifier')] : [])),
      faults: (config.faults ?? []).map(({ entity, name }) => ({
        name: name ?? this.#name(entity),
        present: this.#read(entity, ({ state }) => RUNNING[state]),
      })),
    };
  }

  /**
   * A source's effort while it is the one answering the call. Some equipment gives no number at its lowest
   * setting; the owner can say what that means, and the reading is then marked estimated.
   */
  #effort(source: SourceConfig | undefined, zone: ZoneReadings, when: Activity) {
    const nothing = { now: UNKNOWN as Reading<number>, past: new Series<number>([]), estimated: new Series<boolean>([]) };
    if (!source) return nothing;
    const assumed = share(source.effort_when_unreported);
    const reported = source.effort ? this.#series(source.effort, numberIn) : new Series<number>([]);
    const past = zone.activities.with(reported, (activity, percent) =>
      activity !== when ? undefined : percent ? Math.min(1, percent / 100) : assumed,
    );
    const estimated = zone.activities.with(reported, (activity, percent) => activity === when && !percent && assumed !== undefined);
    const { activity } = zone;
    if (activity.mark === 'unknown' || activity.value !== when) return { ...nothing, past, estimated };
    const live: Reading<number> = source.effort ? this.#read(source.effort, numberIn) : UNKNOWN;
    const now: Reading<number> =
      live.mark !== 'unknown' && live.value > 0
        ? { ...live, value: Math.min(1, live.value / 100) }
        : assumed !== undefined
          ? { mark: 'estimated', value: assumed, updatedAt: activity.updatedAt }
          : UNKNOWN;
    return { now, past, estimated };
  }

  #room({ name, temperature, humidity, particles, co2 }: RoomConfig): Room {
    const number = (id: string | undefined) => (id ? this.#number(id) : UNKNOWN);
    const degrees = (m: Moment) => this.#toHouseUnit(numberIn(m), this.#hass.states[temperature!]);
    return {
      name,
      temperature: temperature ? this.#read(temperature, degrees, this.#unit) : UNKNOWN,
      humidity: number(humidity),
      particles: number(particles),
      co2: number(co2),
      temperatures: temperature ? this.#series(temperature, degrees) : new Series([]),
      humidities: humidity ? this.#series(humidity, numberIn) : new Series([]),
      particlesPast: particles ? this.#series(particles, numberIn) : new Series([]),
    };
  }

  #switchable(entityId: string, name = this.#name(entityId)): Switchable {
    // A humidifier entity is "on" while it merely watches the humidity; its action says whether it runs.
    const running = ({ state, attributes }: Moment) =>
      typeof attributes.action === 'string' ? RUNNING[attributes.action] : RUNNING[state];
    return { name, running: this.#read(entityId, running), past: this.#series(entityId, running) };
  }

  #name(entityId: string): string {
    const name = this.#hass.states[entityId]?.attributes.friendly_name;
    return typeof name === 'string' ? name : entityId;
  }

  #reporting(entityId: string): HassEntity | undefined {
    const entity = this.#hass.states[entityId];
    return entity && isReporting(entity) ? entity : undefined;
  }

  #read<T>(entityId: string, read: (moment: Moment) => T | undefined, unit?: string): Reading<T> {
    const entity = this.#hass.states[entityId];
    if (!entity) return UNKNOWN;
    const changedAt = new Date(entity.last_changed);
    const value = isReporting(entity) ? read(entity) : undefined;
    if (value === undefined) return { mark: 'unknown', changedAt };
    return { mark: 'known', value, ...(unit && { unit }), updatedAt: new Date(entity.last_updated), changedAt };
  }

  #number(entityId: string): Reading<number> {
    const unit = this.#hass.states[entityId]?.attributes.unit_of_measurement;
    return this.#read(entityId, numberIn, typeof unit === 'string' ? unit : undefined);
  }

  #series<T>(entityId: string, read: (moment: Moment) => T | undefined): Series<T> {
    return new Series(this.#past.of(entityId).map((m) => ({ at: m.at, value: isReporting(m) ? read(m) : undefined })));
  }

  #temperatureIn({ attributes }: Moment, key: string): number | undefined {
    const value = attributes[key];
    return typeof value === 'number' ? this.#convert(value, attributes.temperature_unit) : undefined;
  }

  #targetIn(moment: Moment): Target | undefined {
    const one = this.#temperatureIn(moment, 'temperature');
    if (one !== undefined) return { low: one, high: one };
    const low = this.#temperatureIn(moment, 'target_temp_low');
    const high = this.#temperatureIn(moment, 'target_temp_high');
    return low !== undefined && high !== undefined ? { low, high } : undefined;
  }

  #toHouseUnit(value: number | undefined, entity: HassEntity | undefined): number | undefined {
    return value === undefined ? undefined : this.#convert(value, entity?.attributes.unit_of_measurement);
  }

  #convert(value: number, from: unknown): number {
    if (from === '°C' && this.#unit === '°F') return value * 1.8 + 32;
    if (from === '°F' && this.#unit === '°C') return (value - 32) / 1.8;
    return value;
  }
}

const isSource = (part: PartConfig): part is SourceConfig => part.type === 'burner' || part.type === 'air_conditioner';

const WEARING: ReadonlySet<string> = new Set<WearingPart>(['filter', 'humidifier', 'uv_lamp', 'electrostatic_cell']);
const wearsOut = (part: PartConfig): part is WearingPartConfig => WEARING.has(part.type);

/** "22:00" as minutes after midnight. */
const minutesOfDay = (clock: unknown): number | undefined => {
  const match = typeof clock === 'string' ? /^(\d{1,2}):(\d{2})/.exec(clock) : null;
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined;
};

const isReporting = ({ state }: { state: string }): boolean => state !== 'unavailable' && state !== 'unknown';

const activityIn = ({ attributes: { hvac_action: action } }: Moment): Activity | undefined =>
  typeof action === 'string' ? ACTIVITY[action] : undefined;

const numberIn = ({ state }: Moment): number | undefined => {
  const value = state.trim() === '' ? Number.NaN : Number(state);
  return Number.isFinite(value) ? value : undefined;
};

const share = (percent: number | undefined): number | undefined =>
  percent === undefined ? undefined : Math.max(0, Math.min(1, percent / 100));
