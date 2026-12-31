import { PART_KINDS, type HouseDescription, type NamedEntity, type OutdoorAirConfig, type PartConfig, type RoomConfig, type SystemConfig } from '../HvacCardConfig.ts';
import { ECHOES, EQUIPMENT, OUTDOOR_AIR, POLLUTANTS, scaleOf, VEHICLES, type Place } from './KnownEntities.ts';
import type { AreaEntry, DeviceEntry, EntityEntry, HassEntity, HomeAssistant } from './types.ts';

/** Something in the home that the owner can accept. */
export interface Candidate {
  entity: string;
  name: string;
  /** What helps to recognise it: where it is, who made it, or what it says now. */
  detail: string;
}

export interface FoundRoom {
  room: RoomConfig;
  detail: string;
}

export interface Equipment {
  parts: PartConfig[];
  faults: NamedEntity[];
  /** False when what is known about this integration was never tried on real equipment. */
  tested: boolean;
  /** What is known about where the heat comes from. Undefined when the thermostat only cools. */
  heat?: 'found' | 'heat pump' | 'not said';
}

/** The readings of a room, by the device class of the sensors that give them. */
export const ROOM_SENSORS = { temperature: 'temperature', humidity: 'humidity', particles: 'pm25', co2: 'carbon_dioxide' } as const;
export type RoomReading = keyof typeof ROOM_SENSORS;
const READING_NAME: Record<RoomReading, string> = { temperature: 'temperature', humidity: 'humidity', particles: 'fine particles', co2: 'CO₂' };

const OPENING_CLASSES = ['window', 'door', 'opening', 'garage_door'];

// Names are only ever used to suggest or to leave out, never to switch something on.
const OUTDOORS = /outdoor|outside|exterior|yard|garden|patio|porch|balcony|terrace|driveway/i;
const NOT_ROOM_AIR = /fridge|freezer|refrigerat|oven|chip|cpu|processor|battery|water|coil|dew|feels|target|set[ _]?point|set[ _]temperature|supply|return|inlet|outlet|pool|aquarium/i;
/** Bits of `supported_features`. */
const SETS_TARGET = 1 | 2;
const HOURLY_FORECAST = 2;

const EXHAUST = /exhaust|extract|bath|hood|vent/i;

/**
 * Looks through the home for what a House description needs. Sure finds are known by their integration's own names;
 * everything else is a guess by type, which the dialog only suggests.
 */
export class HomeSearch {
  readonly #hass: HomeAssistant;

  constructor(hass: HomeAssistant) {
    this.#hass = hass;
  }

  exists(entity: string): boolean {
    return this.#hass.states[entity] !== undefined;
  }

  nameOf(entity: string): string {
    const name = this.#hass.states[entity]?.attributes.friendly_name;
    return typeof name === 'string' ? name : entity;
  }

  unitOf(entity: string): string | undefined {
    const unit = this.#hass.states[entity]?.attributes.unit_of_measurement;
    return typeof unit === 'string' ? unit : undefined;
  }

  /** Every thermostat, the likeliest first. A car's climate control is not one. */
  get thermostats(): Candidate[] {
    const vehicles = this.#vehicles();
    const likely = ({ entity_id: id, state, attributes }: HassEntity) => {
      const modes = Array.isArray(attributes.hvac_modes) ? attributes.hvac_modes : [];
      return (
        (EQUIPMENT[this.#entry(id)?.platform ?? ''] ? 4 : 0) + ('hvac_action' in attributes ? 2 : 0) +
        (modes.includes('cool') || modes.includes('heat_cool') ? 1 : 0) - (state === 'unavailable' ? 3 : 0) -
        // A controller that only passes its mode on to the rooms, such as evohome's.
        (typeof attributes.supported_features === 'number' && !(attributes.supported_features & SETS_TARGET) ? 2 : 0)
      );
    };
    return this.#all('climate')
      .filter(({ entity_id: id }) => !VEHICLES.has(this.#entry(id)?.platform ?? '') && !vehicles.has(this.#entry(id)?.device_id ?? ''))
      .sort((a, b) => likely(b) - likely(a) || a.entity_id.localeCompare(b.entity_id))
      .map(({ entity_id: id }) => this.#candidate(id, [this.#areaOf(id)?.name, this.#makerOf(id)]));
  }

  /** Whether two thermostats belong to one device, and so to one system. */
  sameDevice(one: string, other: string): boolean {
    const device = this.#entry(one)?.device_id;
    return device !== undefined && device === this.#entry(other)?.device_id;
  }

  /** What certainly belongs to the system behind these thermostats. */
  equipment(thermostats: readonly string[]): Equipment {
    const parts = new Map<PartConfig['type'], PartConfig>();
    const faults: NamedEntity[] = [];
    const makers = thermostats.map((id) => ({ id, known: EQUIPMENT[this.#entry(id)?.platform ?? ''] }));
    let tested = makers.every(({ known }) => known?.tested !== false);
    let heatPump = false;
    const stages: { id: string; of: readonly PartConfig['type'][] }[] = [];
    const add = (type: PartConfig['type'], more: object = {}) => parts.set(type, { type, ...parts.get(type), ...more } as PartConfig);
    for (const { entity_id: id, platform = '', translation_key: key = id.split('.')[0]! } of this.#onDevicesOf(thermostats)) {
      const place: Place | undefined = EQUIPMENT[platform]?.places[key];
      if (!place || !this.exists(id)) continue;
      tested &&= EQUIPMENT[platform]!.tested;
      if ('heatPump' in place) heatPump = true;
      else if ('heatersIn' in place) {
        const choices = String(this.#hass.states[id]?.attributes[place.heatersIn] ?? '');
        if (choices.includes('heat pump only')) heatPump = true;
        if (choices.includes('electric heat only')) add('electric_heater');
      }
      else if ('stageOf' in place) stages.push({ id, of: place.stageOf });
      else if ('fault' in place) faults.push({ entity: id, name: place.fault });
      else add(place.part, { ...('speeds' in place && { speeds: place.speeds }), ...(place.as && { [place.as]: id }) });
    }
    const offers = (attribute: string, ...wanted: string[]) => (id: string) => {
      const modes = this.#hass.states[id]?.attributes[attribute];
      return Array.isArray(modes) && (wanted.length ? wanted.some((mode) => modes.includes(mode)) : modes.length > 0);
    };
    // A heat pump cools with the same unit it heats with. As an air conditioner it would be shown resting all winter.
    if (heatPump) {
      add('heat_pump', { ...parts.get('air_conditioner'), type: 'heat_pump' });
      parts.delete('air_conditioner');
    } else if (thermostats.some(offers('hvac_modes', 'cool', 'heat_cool'))) add('air_conditioner');
    if (makers.some(({ id, known }) => known?.fanModesMeanFan && offers('fan_modes')(id))) add('fan');
    for (const { id, of } of stages)
      for (const type of of.map((kind) => (kind === 'air_conditioner' && heatPump ? 'heat_pump' : kind))) if (parts.has(type) && !('effort' in parts.get(type)!)) add(type, { effort: id });
    const heats = thermostats.some(offers('hvac_modes', 'heat', 'heat_cool'));
    const heat = heatPump ? 'heat pump' : parts.has('burner') || parts.has('electric_heater') ? 'found' : 'not said';
    return { parts: PART_KINDS.flatMap((type) => parts.get(type) ?? []), faults, tested, ...(heats && { heat }) };
  }

  /** A system as it starts out: its thermostats, with everything that is certain switched on. */
  system(thermostats: readonly string[]): SystemConfig {
    const { parts, faults } = this.equipment(thermostats);
    return { zones: thermostats.map((entity) => ({ entity })), ...(parts.length && { parts }), ...(faults.length && { faults }) };
  }

  /** Sensors beside the thermostat that report a problem, by type only. */
  problems(thermostats: readonly string[]): Candidate[] {
    return this.#onDevicesOf(thermostats)
      .filter(({ entity_id: id }) => id.startsWith('binary_sensor.') && this.#classOf(id) === 'problem')
      .map(({ entity_id: id }) => this.#candidate(id, [this.#says(id)]));
  }

  /** Weather sources, those that say what the coming hours bring first. A thermostat's own often gives only days. */
  get weathers(): (Candidate & { hourly: boolean })[] {
    return this.#all('weather')
      .map(({ entity_id: id, attributes }) => ({ ...this.#candidate(id, [this.#says(id)]), hourly: (Number(attributes.supported_features) & HOURLY_FORECAST) > 0 }))
      .sort((a, b) => Number(b.hourly) - Number(a.hourly));
  }

  /** Whether a sensor says when something runs. Some humidifiers say only that they are allowed to. */
  saysWhenItRuns(entity: string): boolean {
    return !entity.startsWith('humidifier.') || typeof this.#hass.states[entity]?.attributes.action === 'string';
  }

  /** Temperature sensors outdoors. One on the equipment may sit in the sun or in its exhaust. */
  outdoorTemperatures(thermostats: readonly string[]): (Candidate & { onEquipment: boolean })[] {
    const beside = new Set(this.#onDevicesOf(thermostats).map(({ entity_id: id }) => id));
    return this.#sensors('temperature')
      .filter((id) => this.#isOutdoors(id) && !NOT_ROOM_AIR.test(this.nameOf(id)))
      .map((id) => ({ ...this.#candidate(id, [this.#says(id)]), onEquipment: beside.has(id) && !EQUIPMENT[this.#entry(id)?.platform ?? '']?.outdoorsFromAfar }));
  }

  /** Outdoor air. Only an index whose scale is certain is a sure find. The rest adds to the details. */
  get outdoorAir(): (Candidate & OutdoorAirConfig & { sure: boolean })[] {
    const indexes = this.#sensors('aqi').flatMap((id) => {
      const scale = this.scaleOf(id);
      return scale ? [{ ...this.#candidate(id, ['US air quality index', this.#says(id)]), scale, sure: true }] : [];
    });
    const particles = this.#sensors('pm25')
      // AirNow works its particles out from its index, so they are not a second reading.
      .filter((id) => this.#isOutdoors(id) && this.#entry(id)?.platform !== 'airnow')
      .map((id) => ({ ...this.#candidate(id, ['Fine particles', this.#says(id)]), scale: 'pm25' as const, sure: false }));
    const pollutants = POLLUTANTS.flatMap((kind) => this.#sensors(kind))
      .filter((id) => this.#isOutdoors(id))
      .map((id) => ({ ...this.#candidate(id, [this.#says(id)]), sure: false }));
    return [...indexes, ...particles, ...pollutants];
  }

  /** Whether a sensor measures the amount of something in the air, so that asking for its scale makes no sense. */
  isPollutant(entity: string): boolean {
    return POLLUTANTS.includes(this.#classOf(entity) ?? '');
  }

  /** The scale of an outdoor sensor, if there is no doubt about it. */
  scaleOf(entity: string): OutdoorAirConfig['scale'] {
    return this.#classOf(entity) === 'pm25' ? 'pm25' : scaleOf(this.#entry(entity), this.nameOf(entity));
  }

  get openings(): Candidate[] {
    const vehicles = this.#vehicles();
    return this.#all('binary_sensor')
      .map(({ entity_id: id }) => id)
      .filter((id) => {
        const entry = this.#entry(id);
        return OPENING_CLASSES.includes(this.#classOf(id) ?? '') && !entry?.entity_category && !vehicles.has(entry?.device_id ?? '');
      })
      .map((id) => this.#candidate(id, [this.#says(id)]));
  }

  get exhaustFans(): Candidate[] {
    return [...this.#all('fan'), ...this.#all('switch')]
      // A thermostat's own switch for its ventilator only sets a timer, and a ventilator brings air in as well.
      .filter(({ entity_id: id }) => EXHAUST.test(`${this.nameOf(id)} ${id}`) && !this.#entry(id)?.entity_category && !EQUIPMENT[this.#entry(id)?.platform ?? ''])
      .map(({ entity_id: id }) => this.#candidate(id, [this.#areaOf(id)?.name, this.#says(id)]));
  }

  /**
   * The home's areas that have sensors for a room's air, then the thermostat's room sensors that are in no area.
   * The thermostat's own readings are not a second room. ecobee's CO₂ is worked out from other gases, so it is no loss.
   */
  rooms(thermostats: readonly string[]): FoundRoom[] {
    const beside = new Set(this.#onDevicesOf(thermostats).map(({ entity_id: id }) => id));
    const readings = Object.keys(ROOM_SENSORS) as RoomReading[];
    const areas = Object.values(this.#hass.areas ?? {}).filter((area) => area !== undefined);
    const byPlace = new Map<string, Partial<Record<RoomReading, string[]>>>();
    for (const reading of readings)
      for (const id of this.#sensors(ROOM_SENSORS[reading])) {
        if (beside.has(id) || ECHOES.has(this.#entry(id)?.translation_key ?? '') || this.#isOutdoors(id) || NOT_ROOM_AIR.test(this.nameOf(id))) continue;
        const place = this.#areaOf(id)?.name ?? this.#roomOfSensor(id, thermostats);
        if (!place || OUTDOORS.test(place)) continue;
        // A room sensor often has the name of an area it was never put in.
        const name = areas.find((area) => area.name.toLowerCase() === place.toLowerCase())?.name ?? place;
        const found = byPlace.get(name) ?? {};
        byPlace.set(name, { ...found, [reading]: [...(found[reading] ?? []), id] });
      }
    // What the owner chose to stand for an area beats anything found by type.
    for (const { name, temperature_entity_id: temperature, humidity_entity_id: humidity } of areas)
      if (temperature || humidity) byPlace.set(name, { ...byPlace.get(name), ...(temperature && { temperature: [temperature] }), ...(humidity && { humidity: [humidity] }) });
    const names = new Set([...areas.map(({ name }) => name), ...byPlace.keys()]);
    return [...names].flatMap((name) => {
      const found = byPlace.get(name) ?? {};
      const given = readings.filter((reading) => found[reading]);
      return given.length ? [{ room: { name, ...found }, detail: capital(given.map((reading) => READING_NAME[reading]).join(', ')) }] : [];
    });
  }

  /** The room a thermostat's sensor stands in, by the name its owner gave it in the maker's app. */
  #roomOfSensor(entity: string, thermostats: readonly string[]): string | undefined {
    const entry = this.#entry(entity);
    const device: DeviceEntry | undefined = this.#hass.devices?.[entry?.device_id ?? ''];
    if (!device) return undefined;
    const through = thermostats.some((id) => {
      const own = this.#entry(id);
      if (!own?.device_id) return false;
      return device.via_device_id === own.device_id || (own.platform === entry!.platform && EQUIPMENT[own.platform ?? '']?.roomSensors);
    });
    return through ? (device.name_by_user ?? device.name ?? undefined)?.replace(/ sensor$/i, '') : undefined;
  }

  /** The house as it starts out, from what is certain: the likeliest thermostat with its equipment, and the weather. */
  house(): HouseDescription {
    const [likeliest, ...others] = this.thermostats;
    const weather = this.weathers[0]?.entity;
    const air = this.outdoorAir.find(({ sure }) => sure);
    return {
      version: 1,
      ...(weather && { weather }),
      ...(air && { outdoor_air: [{ entity: air.entity, ...(air.scale && { scale: air.scale }) }] }),
      systems: likeliest ? [this.system([likeliest.entity, ...others.map(({ entity }) => entity).filter((entity) => this.sameDevice(entity, likeliest.entity))])] : [],
    };
  }

  #entry(entity: string): EntityEntry | undefined {
    return this.#hass.entities?.[entity];
  }

  #all(domain: string): HassEntity[] {
    return Object.values(this.#hass.states).filter(
      (entity): entity is HassEntity => entity !== undefined && entity.entity_id.startsWith(`${domain}.`) && !this.#entry(entity.entity_id)?.hidden,
    );
  }

  /** Sensors of one kind that are about the home, not about the health of a device. */
  #sensors(deviceClass: string): string[] {
    const vehicles = this.#vehicles();
    return this.#all('sensor')
      .map(({ entity_id: id }) => id)
      .filter((id) => this.#classOf(id) === deviceClass && !this.#entry(id)?.entity_category && !vehicles.has(this.#entry(id)?.device_id ?? ''));
  }

  #classOf(entity: string): string | undefined {
    const value = this.#hass.states[entity]?.attributes.device_class;
    return typeof value === 'string' ? value : undefined;
  }

  #areaOf(entity: string): AreaEntry | undefined {
    const entry = this.#entry(entity);
    return this.#hass.areas?.[entry?.area_id ?? this.#hass.devices?.[entry?.device_id ?? '']?.area_id ?? ''];
  }

  #makerOf(entity: string): string | undefined {
    return this.#hass.devices?.[this.#entry(entity)?.device_id ?? '']?.manufacturer ?? undefined;
  }

  #isOutdoors(entity: string): boolean {
    return OUTDOOR_AIR.has(this.#entry(entity)?.platform ?? '') || OUTDOORS.test(`${this.nameOf(entity)} ${this.#areaOf(entity)?.name ?? ''}`);
  }

  #onDevicesOf(entities: readonly string[]): EntityEntry[] {
    const devices = new Set(entities.flatMap((id) => this.#entry(id)?.device_id ?? []));
    return Object.values(this.#hass.entities ?? {}).filter(
      (entry): entry is EntityEntry => entry?.device_id !== undefined && devices.has(entry.device_id) && !entry.hidden,
    );
  }

  /** Devices that say where they are by satellite, and those of integrations that are only for cars. */
  #vehicles(): Set<string> {
    const devices = new Set<string>();
    for (const entry of Object.values(this.#hass.entities ?? {}))
      if (entry?.device_id && (VEHICLES.has(entry.platform ?? '') || this.#hass.states[entry.entity_id]?.attributes.source_type === 'gps')) devices.add(entry.device_id);
    return devices;
  }

  #says(entity: string): string | undefined {
    const state = this.#hass.states[entity];
    if (!state) return undefined;
    return this.#hass.formatEntityState?.(state) ?? [state.state, state.attributes.unit_of_measurement].filter(Boolean).join(' ');
  }

  #candidate(entity: string, details: (string | undefined)[]): Candidate {
    return { entity, name: this.nameOf(entity), detail: details.filter(Boolean).join(' · ') };
  }
}

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
