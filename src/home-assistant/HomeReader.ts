import { isKnownPart, sensorsOf, type HouseDescription, type NamedEntity, type PartConfig, type RoomConfig, type SourceConfig, type SystemConfig, type WearingPartConfig } from '../HvacCardConfig.ts';
import { Abbreviations } from '../model/Abbreviations.ts';
import type { Extra, ForecastHour, Heater, HeaterKind, House, Levels, Room, Switchable, SystemReadings, WearingPart, WeatherReadings } from '../model/House.ts';
import { UNKNOWN, valueOf, type Reading } from '../model/Reading.ts';
import { Series } from '../model/Series.ts';
import { floorFromName, kindFromName } from '../model/RoomKind.ts';
import { TYPICAL, volumeOf } from '../model/Typical.ts';
import { togetherFor, type Activity, type Target, type ZoneReadings } from '../model/ZoneReadings.ts';
import { EffortScale, numberOf, seenTwice } from './EffortScale.ts';
import { PastStates } from './PastStates.ts';
import { presetIn } from './ThermostatAttributes.ts';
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
  drying: false,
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

  /** Every entity a house description refers to, split by whether its readings are in its attributes. */
  static entities(config: HouseDescription): { attributes: string[]; states: string[]; airOnly: string[] } {
    const present = (ids: (string | undefined)[]) => [...new Set(ids.filter((id) => id !== undefined))];
    const parts = config.systems.flatMap(partsIn);
    const extras = [config, ...config.systems, ...(config.rooms ?? [])].flatMap((owner) => owner.extras ?? []);
    return {
      attributes: present([config.weather, ...config.systems.flatMap(({ zones }) => zones.map(({ entity }) => entity))]),
      states: present(
        parts.flatMap((part) => {
          if (isSource(part)) return [part.effort];
          return part.type === 'fan' ? [part.airflow] : [];
        }),
      ),
      airOnly: present([
        ...parts.filter(wearsOut).flatMap(({ entity, remaining }) => [entity, remaining]),
        ...config.systems.flatMap((system) => (system.faults ?? []).map(({ entity }) => entity)),
        ...(config.rooms ?? []).flatMap(({ temperature, humidity, particles, co2 }) => [temperature, humidity, particles, co2].flatMap(sensorsOf)),
        config.outdoor_temperature,
        ...[...(config.outdoor_air ?? []), ...(config.openings ?? []), ...(config.exhaust_fans ?? []), ...extras].map(({ entity }) => entity),
      ]),
    };
  }

  house(config: HouseDescription, onPurpose: (entityId: string, since: string) => boolean = () => false): House {
    const { weather, outdoor_temperature: sensor } = config;
    const sun = this.#sun();
    return {
      temperatureUnit: this.#unit,
      volume: volumeOf(config, this.#hass.config.unit_system.length === 'mi' ? 'feet' : 'metres'),
      weather: {
        temperature: weather ? this.outdoorTemperature(weather) : UNKNOWN,
        ...(sensor && { here: this.#read(sensor, (m) => this.#toHouseUnit(numberIn(m), this.#hass.states[sensor]), this.#unit) }),
        ...(weather && this.#reporting(weather) && { condition: this.#reporting(weather)!.state }),
        temperatures: weather ? this.#series(weather, (m) => this.#temperatureIn(m, 'temperature')) : new Series([]),
        ...(sun && { sun }),
      },
      outdoorAir: (config.outdoor_air ?? []).map(({ entity, scale }) => {
        const unit = this.#hass.states[entity]?.attributes.unit_of_measurement;
        return {
          name: this.#name(entity),
          scale: scale ?? 'unknown',
          value: this.#number(entity),
          says: this.#says(entity),
          ...(typeof unit === 'string' && unit && { unit }),
          past: this.#series(entity, numberIn),
        };
      }),
      rooms: (config.rooms ?? []).map((room) => this.#room(room)),
      openings: (config.openings ?? []).map(({ entity, name, zone }) => ({
        ...(zone && { zone }),
        id: entity,
        name: name ?? this.#name(entity),
        open: this.#read(entity, ({ state }) => (state === 'on' || state === 'open' ? true : state === 'off' || state === 'closed' ? false : undefined)),
        onPurpose: onPurpose(entity, this.#hass.states[entity]?.last_changed ?? ''),
      })),
      exhaustFans: (config.exhaust_fans ?? []).map(({ entity, name }) => this.#switchable(entity, name)),
      extras: this.#extras(config.extras),
      systems: this.#systems(config),
    };
  }

  #systems({ systems, rooms }: HouseDescription): SystemReadings[] {
    const short = Abbreviations.for(systems, (entity) => this.#name(entity));
    // A unit can stand in a zone's room, but not in that of another unit that is itself a guest there.
    const hosts = new Set(systems.filter(({ kind, zone, zones }) => !(kind && zone && zones.length === 1)).flatMap(({ zones }) => zones.map(({ entity }) => entity)));
    return systems.map((config, n) => {
      const system = this.#system(config, rooms);
      const [own, { kind, zone }] = [short.ofSystem(n), config];
      // Several heads on one system are in as many rooms, so one answer can't be true of them all.
      const guest = zone && hosts.has(zone) && system.zones.length === 1 && system.id !== zone;
      return {
        ...system,
        zones: system.zones.map((one, z) => ({ ...one, short: short.ofZone(n, z) })),
        ...(own && { short: own }),
        ...(kind && { inRoom: { kind, ...(guest && { zone }) } }),
      };
    });
  }

  /** A Zone as its climate entity reports it. Activity is never worked out from the mode. */
  zone(entityId: string, name = this.#name(entityId)): ZoneReadings {
    const attributes = this.#reporting(entityId)?.attributes;
    const preset = attributes && presetIn(attributes);
    const activity = this.#activityOf(entityId);
    const nextChange = minutesOfDay(attributes?.next_activity_time);
    const target = (moment: Moment) => this.#targetIn(moment);
    const temperature = (moment: Moment) => this.#temperatureIn(moment, 'current_temperature');
    const humidity = ({ attributes: a }: Moment) => (typeof a.current_humidity === 'number' ? a.current_humidity : undefined);
    return {
      id: entityId,
      name,
      reporting: this.#reporting(entityId) !== undefined,
      activity: this.#read(entityId, activity),
      temperature: this.#read(entityId, temperature, this.#unit),
      humidity: this.#read(entityId, humidity, '%'),
      target: this.#read(entityId, target, this.#unit),
      ...(preset && { preset }),
      ...(nextChange !== undefined && { nextChange }),
      activities: this.#series(entityId, activity),
      temperatures: this.#series(entityId, temperature),
      humidities: this.#series(entityId, humidity),
      targets: this.#series(entityId, target),
    };
  }

  /**
   * How to read a thermostat's activity. Some never tell their online service what they do, except that the fan
   * runs, which it also does while heating. Such a thermostat has gaps and only ever says "fan", so that is no answer.
   */
  #activityOf(entityId: string): (moment: Moment) => Activity | undefined {
    const now = this.#reporting(entityId);
    const said = [...this.#past.of(entityId).filter(isReporting), ...(now ? [now] : [])].filter(({ state }) => state !== 'off').map(activityIn);
    const onlyFan = said.includes(undefined) && said.every((activity) => activity === undefined || activity === 'fan');
    return onlyFan ? (moment) => (moment.state === 'off' ? activityIn(moment) : undefined) : activityIn;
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

  #system(config: SystemConfig, rooms: RoomConfig[] = []): SystemReadings {
    const parts = partsIn(config);
    const zones = config.zones.map(({ entity, name, floor }): ZoneReadings => {
      const zone = this.zone(entity, name);
      const own = rooms.find((room) => room.zones?.[0] === entity);
      const kind = own?.kind ?? kindFromName(own?.name ?? '') ?? kindFromName(zone.name);
      const where = floor ?? floorFromName(zone.name);
      return { ...zone, ...(where && { floor: where }), ...(kind && { kind }) };
    });
    const demand: Demand = { zones, ...togetherFor(zones) };
    const fan = parts.find((part) => part.type === 'fan');
    const airflows = fan?.airflow ? this.#series(fan.airflow, numberIn) : new Series<number>([]);
    const airflow: Reading<number> = fan?.airflow ? this.#number(fan.airflow) : UNKNOWN;
    const assumed = fan?.airflow ? TYPICAL.airflow[String(this.#hass.states[fan.airflow]?.attributes.unit_of_measurement)] : undefined;
    const maxAirflow = Math.max(fan?.max_airflow ?? assumed ?? 0, seenTwice(airflows.points.map(({ value = 0 }) => value))) || undefined;
    const sources = parts.filter(isSource);
    const pump = sources.find(({ type }) => type === 'heat_pump');
    const cool = this.#effort(sources.find(({ type }) => type === 'air_conditioner') ?? pump, demand, 'cooling');
    const { heaters, ...heat } = this.#heat([...(pump ? [pump] : []), ...sources.filter(isOtherHeater)], demand);
    return {
      id: zones[0]!.id,
      name: config.name ?? namesOf(zones.map(({ name }) => name)),
      ...demand,
      parts: new Set(parts.map(({ type }) => type)),
      otherParts: (config.parts ?? []).filter((part) => !isKnownPart(part)).map(({ type }) => inWords(type)),
      airflow,
      airflows,
      ...(maxAirflow !== undefined && { maxAirflow }),
      heaters,
      effort: { heat: heat.now, cool: cool.now },
      efforts: { heat: heat.past, cool: cool.past },
      levels: { heat: heat.levels, cool: cool.levels },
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
      extras: this.#extras(config.extras),
    };
  }

  /** Everything that warms the house, the main one first, and the effort of whichever is at work. */
  #heat(sources: SourceConfig[], demand: Demand) {
    const each = sources.map((source) => ({ source, ...this.#effort(source, demand, 'heating') }));
    const [main] = each;
    const several = each.length > 1;
    const { activity } = demand;
    const heaters = each.map(({ source, now, levels, runs }): Heater => {
      // With a single heater, a call that is answered means that it runs.
      const warms = activity.mark !== 'unknown' && (activity.value === 'heating' || activity.value === 'defrosting');
      const running: Reading<boolean> = !warms ? UNKNOWN : several ? runs : { ...activity, value: true };
      return {
        kind: source.type as HeaterKind, backup: source.type !== 'heat_pump' && main!.source.type === 'heat_pump',
        running, levels, effort: valueOf(running) ? now : UNKNOWN,
      };
    });
    if (!main) return { heaters, ...this.#effort(undefined, demand, 'heating') };
    if (!several) return { heaters, ...main };
    const at = heaters.findIndex(({ running }) => valueOf(running));
    const moments = [...new Set(each.flatMap(({ ran }) => ran.points.map((point) => point.at)))].sort((a, b) => a - b);
    const leading = new Series(moments.map((time) => ({ at: time, value: Math.max(0, each.findIndex(({ ran }) => ran.at(time))) })));
    const led = <T>(own: (one: (typeof each)[number]) => Series<T>): Series<T> =>
      each.slice(1).reduce((all, one, n) => leading.with(own(one), (who, value) => (who === n + 1 ? { value } : undefined)).with(all, (mine, rest) => (mine ? mine.value : rest)), own(main));
    return { heaters, now: heaters[at]?.effort ?? UNKNOWN, levels: (each[at] ?? main).levels, past: led(({ past }) => past), estimated: led(({ estimated }) => estimated) };
  }

  /**
   * A source's effort while it is the one answering the call. Some equipment gives no number at its lowest
   * setting, and most gives none at all. How many speeds it has then says what to assume, and the reading is
   * marked estimated. With a single speed there is nothing to estimate: it runs at full or not at all.
   * The highest stage is full and a lower one is estimated, see EffortScale. Without a sensor of its own the
   * thermostats are asked, and of several the one that says most counts.
   */
  #effort(source: SourceConfig | undefined, { zones, activity, activities }: Demand, when: 'heating' | 'cooling') {
    const nothing = { now: UNKNOWN as Reading<number>, past: new Series<number>([]), estimated: new Series<boolean>([]), levels: 'none' as Levels, runs: UNKNOWN as Reading<boolean>, ran: new Series<boolean>([]) };
    if (!source) return nothing;
    const answering = activity.mark !== 'unknown' && activity.value === when;
    const askedBy = source.effort ? [{ id: source.effort, activity, activities }] : zones;
    const scale = new EffortScale(source, when, this.#hass.states[askedBy[0]!.id]?.attributes.unit_of_measurement, askedBy.flatMap((asked) => {
      const live = this.#hass.states[asked.id];
      return [
        ...this.#past.of(asked.id).filter(({ at }) => asked.activities.at(at) === when),
        ...(live && valueOf(asked.activity) === when ? [live] : []),
      ];
    }));
    const each = <T>(read: (moment: Moment) => T | undefined) =>
      askedBy.map(({ id }) => ({ now: this.#read(id, read), past: this.#series(id, read) }));
    const { speeds, levels } = scale;
    const assumed = share(source.effort_when_unreported) ?? (speeds && TYPICAL.effort[speeds]);
    const mark = speeds === 'one' && source.effort_when_unreported === undefined ? 'known' : 'estimated';
    const guessed = (value: number) => scale.guesses && value < 1;
    const shares = each((moment) => scale.shareIn(moment));
    const reported = shares.length > 1 ? Series.together(shares.map((one) => one.past), highest) : shares[0]!.past;
    const past = activities.with(reported, (doing, value) => (doing === when ? (value ?? assumed) : undefined));
    const estimated = activities.with(reported, (doing, value) =>
      doing === when && (value === undefined ? assumed !== undefined && mark === 'estimated' : guessed(value)),
    );
    const running = each((moment) => scale.runsIn(moment));
    const runs = running.map((one) => one.now).find((one) => valueOf(one)) ?? running.map((one) => one.now).find(({ mark }) => mark === 'unknown') ?? running[0]!.now;
    const ran = activities.with(running.length > 1 ? Series.combined(running.map((one) => one.past), anyOf) : running[0]!.past, (doing, value) => (doing === when ? value : undefined));
    if (!answering) return { ...nothing, past, estimated, levels, runs, ran };
    const said = shares.map((one) => one.now).toSorted((a, b) => (valueOf(b) ?? -1) - (valueOf(a) ?? -1))[0]!;
    const now: Reading<number> =
      said.mark !== 'unknown'
        ? { ...said, ...(guessed(said.value) && { mark: 'estimated' as const }) }
        : assumed !== undefined
          ? { mark, value: assumed, updatedAt: activity.updatedAt }
          : UNKNOWN;
    return { now, past, estimated, levels, runs, ran };
  }

  #room({ name, zones, extras, ...sensors }: RoomConfig): Room {
    const [temperature, humidity, particles, co2] = [sensors.temperature, sensors.humidity, sensors.particles, sensors.co2].map(sensorsOf);
    const degrees = (id: string) => (m: Moment) => this.#toHouseUnit(numberIn(m), this.#hass.states[id]);
    const asIs = () => numberIn;
    const warmth = this.#together(temperature!, degrees, average, this.#unit);
    const damp = this.#together(humidity!, asIs, average);
    // Averaging would hide the one sensor that has something to say.
    const dust = this.#together(particles!, asIs, highest);
    return {
      name,
      ...(zones?.[0] && { zone: zones[0] }),
      temperature: warmth.now,
      humidity: damp.now,
      particles: dust.now,
      co2: this.#together(co2!, asIs, highest).now,
      temperatures: warmth.past,
      humidities: damp.past,
      particlesPast: dust.past,
      extras: this.#extras(extras),
    };
  }

  /** Several sensors as one reading. Those that are silent are left out, and only when all are is it unknown. */
  #together(ids: string[], reader: (id: string) => (moment: Moment) => number | undefined, combine: (values: number[]) => number, unit?: string) {
    const all = ids.map((id) => {
      const read = reader(id);
      const own = this.#hass.states[id]?.attributes.unit_of_measurement;
      return { now: this.#read(id, read, unit ?? (typeof own === 'string' ? own : undefined)), past: this.#series(id, read) };
    });
    const [first = { now: UNKNOWN as Reading<number>, past: new Series<number>([]) }] = all;
    if (all.length < 2) return first;
    const reporting = all.flatMap(({ now }) => (now.mark === 'unknown' ? [] : [now]));
    const latest = reporting.toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
    const now: Reading<number> = latest ? { ...latest, value: combine(reporting.map(({ value }) => value)) } : first.now;
    return { now, past: Series.together(all.map(({ past }) => past), combine) };
  }

  /** In the words Home Assistant uses for it elsewhere. */
  #extras(extras: NamedEntity[] = []): Extra[] {
    return extras.map(({ entity, name }) => ({
      name: name ?? this.#name(entity),
      says: this.#read(entity, () => this.#says(entity)),
    }));
  }

  /** What an entity reports, the way Home Assistant writes it. */
  #says(entityId: string): string {
    const state = this.#hass.states[entityId];
    if (!state) return '';
    return this.#hass.formatEntityState?.(state) ?? [state.state, state.attributes.unit_of_measurement].filter(Boolean).join(' ');
  }

  #switchable(entityId: string, name = this.#name(entityId)): Switchable {
    // A humidifier entity is "on" while it merely watches the humidity. Its action says whether it runs, if it gives one.
    const mayOnly = entityId.startsWith('humidifier.');
    const running = ({ state, attributes }: Moment) =>
      typeof attributes.action === 'string' ? RUNNING[attributes.action] : mayOnly && state === 'on' ? undefined : RUNNING[state];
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

/** What the zones of one system ask of its equipment. */
type Demand = Pick<SystemReadings, 'zones' | 'activity' | 'activities'>;

const partsIn = (system: SystemConfig): PartConfig[] => (system.parts ?? []).filter(isKnownPart);

const inWords = (type: string): string => type.charAt(0).toUpperCase() + type.slice(1).replaceAll('_', ' ');

/** "Downstairs and Study", or "Downstairs and 2 more". */
const namesOf = ([first = '', ...rest]: string[]): string => (rest.length > 1 ? `${first} and ${rest.length} more` : [first, ...rest].join(' and '));

/** Whether any is. One that says nothing leaves it open, unless another says yes. */
const anyOf = (values: (boolean | undefined)[]): boolean | undefined => values.includes(true) || (values.includes(undefined) ? undefined : false);

const average = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const highest = (values: number[]): number => Math.max(...values);

const SOURCES: ReadonlySet<string> = new Set<SourceConfig['type']>(['burner', 'electric_heater', 'heat_pump', 'air_conditioner']);
const isSource = (part: PartConfig): part is SourceConfig => SOURCES.has(part.type);
const isOtherHeater = ({ type }: SourceConfig): boolean => type === 'burner' || type === 'electric_heater';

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

const numberIn = ({ state }: Moment): number | undefined => numberOf(state);

const share = (percent: number | undefined): number | undefined =>
  percent === undefined ? undefined : Math.max(0, Math.min(1, percent / 100));
