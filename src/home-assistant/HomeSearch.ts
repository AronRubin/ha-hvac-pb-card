import type { HouseDescription, NamedEntity, OutdoorAirConfig, PartConfig, RoomConfig, SystemConfig } from '../HvacCardConfig.ts';
import { EQUIPMENT, OUTDOOR_AIR, scaleOf, VEHICLES, type Place } from './KnownEntities.ts';
import type { AreaEntry, EntityEntry, HassEntity, HomeAssistant } from './types.ts';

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
}

/** The readings of a room, by the device class of the sensors that give them. */
export const ROOM_SENSORS = { temperature: 'temperature', humidity: 'humidity', particles: 'pm25', co2: 'carbon_dioxide' } as const;
export type RoomReading = keyof typeof ROOM_SENSORS;
const READING_NAME: Record<RoomReading, string> = { temperature: 'temperature', humidity: 'humidity', particles: 'fine particles', co2: 'CO₂' };

const OPENING_CLASSES = ['window', 'door', 'opening', 'garage_door'];

// Names are only ever used to suggest or to leave out, never to switch something on.
const OUTDOORS = /outdoor|outside|exterior|yard|garden|patio|porch|balcony|terrace|driveway/i;
const NOT_ROOM_AIR = /fridge|freezer|refrigerat|oven|chip|cpu|processor|battery|water|coil|dew|feels|target|set[ _]?point|set[ _]temperature|supply|return|inlet|outlet|pool|aquarium/i;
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
        (modes.includes('cool') || modes.includes('heat_cool') ? 1 : 0) - (state === 'unavailable' ? 3 : 0)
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
    let tested = true;
    const add = (type: PartConfig['type'], more: object = {}) => parts.set(type, { type, ...parts.get(type), ...more } as PartConfig);
    for (const { entity_id: id, platform = '', translation_key: key = '' } of this.#onDevicesOf(thermostats)) {
      const place: Place | undefined = EQUIPMENT[platform]?.places[key];
      if (!place || !this.exists(id)) continue;
      tested &&= EQUIPMENT[platform]!.tested;
      if ('fault' in place) faults.push({ entity: id, name: place.fault });
      else add(place.part, { ...('speeds' in place && { speeds: place.speeds }), ...(place.as && { [place.as]: id }) });
    }
    const cools = thermostats.some((id) => {
      const modes = this.#hass.states[id]?.attributes.hvac_modes;
      return Array.isArray(modes) && (modes.includes('cool') || modes.includes('heat_cool'));
    });
    if (cools) add('air_conditioner');
    const order: PartConfig['type'][] = ['burner', 'air_conditioner', 'fan', 'filter', 'humidifier', 'uv_lamp', 'electrostatic_cell'];
    return { parts: order.flatMap((type) => parts.get(type) ?? []), faults, tested };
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

  get weathers(): Candidate[] {
    return this.#all('weather').map(({ entity_id: id }) => this.#candidate(id, [this.#says(id)]));
  }

  /** Temperature sensors outdoors. One on the equipment may sit in the sun or in its exhaust. */
  outdoorTemperatures(thermostats: readonly string[]): (Candidate & { onEquipment: boolean })[] {
    const beside = new Set(this.#onDevicesOf(thermostats).map(({ entity_id: id }) => id));
    return this.#sensors('temperature')
      .filter((id) => this.#isOutdoors(id) && !NOT_ROOM_AIR.test(this.nameOf(id)))
      .map((id) => ({ ...this.#candidate(id, [this.#says(id)]), onEquipment: beside.has(id) }));
  }

  /** Outdoor air on a scale the card can judge. Only an index whose scale is certain is a sure find. */
  get outdoorAir(): (Candidate & OutdoorAirConfig & { sure: boolean })[] {
    const indexes = this.#sensors('aqi').flatMap((id) => {
      const scale = this.scaleOf(id);
      return scale ? [{ ...this.#candidate(id, ['US air quality index', this.#says(id)]), scale, sure: true }] : [];
    });
    const particles = this.#sensors('pm25')
      // AirNow works its particles out from its index, so they are not a second reading.
      .filter((id) => this.#isOutdoors(id) && this.#entry(id)?.platform !== 'airnow')
      .map((id) => ({ ...this.#candidate(id, ['Fine particles', this.#says(id)]), scale: 'pm25' as const, sure: false }));
    return [...indexes, ...particles];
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
      .filter(({ entity_id: id }) => EXHAUST.test(`${this.nameOf(id)} ${id}`) && !this.#entry(id)?.entity_category)
      .map(({ entity_id: id }) => this.#candidate(id, [this.#areaOf(id)?.name, this.#says(id)]));
  }

  /** The home's areas that have sensors for a room's air. The thermostat's own readings are not a second room. */
  rooms(thermostats: readonly string[]): FoundRoom[] {
    const beside = new Set(this.#onDevicesOf(thermostats).map(({ entity_id: id }) => id));
    const readings = Object.keys(ROOM_SENSORS) as RoomReading[];
    const byArea = new Map<string, Partial<Record<RoomReading, string[]>>>();
    for (const reading of readings)
      for (const id of this.#sensors(ROOM_SENSORS[reading])) {
        const area = this.#areaOf(id);
        if (!area || beside.has(id) || OUTDOORS.test(area.name) || this.#isOutdoors(id) || NOT_ROOM_AIR.test(this.nameOf(id))) continue;
        const found = byArea.get(area.area_id) ?? {};
        byArea.set(area.area_id, { ...found, [reading]: [...(found[reading] ?? []), id] });
      }
    return Object.values(this.#hass.areas ?? {}).flatMap((area) => {
      if (!area) return [];
      const found = { ...byArea.get(area.area_id) };
      // What the owner chose to stand for the area beats anything found by type.
      if (area.temperature_entity_id) found.temperature = [area.temperature_entity_id];
      if (area.humidity_entity_id) found.humidity = [area.humidity_entity_id];
      const given = readings.filter((reading) => found[reading]);
      return given.length ? [{ room: { name: area.name, ...found }, detail: capital(given.map((reading) => READING_NAME[reading]).join(', ')) }] : [];
    });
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
