import type { House, Room } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import type { Series } from '../model/Series.ts';
import { gapTo, type Target, type ZoneReadings } from '../model/ZoneReadings.ts';

export interface RoomComfort {
  name: string;
  temperature: number;
  gap: number;
  /** What its main zone holds. */
  target?: Target;
  zone: ZoneReadings;
  temperatures: Series<number>;
  /** Set when there is no room sensor, and the thermostat stands for the room it hangs in. */
  thermostat: boolean;
}

/** A room this far off, in °F, comes forward. Smaller gaps are ordinary between rooms. */
const COMES_FORWARD = 3;

/** The zone whose target counts in a room: the owner's choice, else the first that has a target. */
export const mainZoneOf = ({ zone }: Pick<Room, 'zone'>, zones: readonly ZoneReadings[]): ZoneReadings =>
  zones.find(({ id }) => id === zone) ?? zones.find(({ target }) => target.mark !== 'unknown') ?? zones[0]!;

/** Every room that reports, against what its main zone holds. */
export class Comfort {
  readonly rooms: RoomComfort[];
  /** Rooms that are set up but silent. */
  readonly silent: string[];
  readonly comesForward: boolean;

  constructor(house: House) {
    const zones = house.systems.flatMap((system) => system.zones);
    const listed = house.rooms
      .filter(({ temperature }) => temperature.mark !== 'unknown' || temperature.changedAt)
      .map((room) => ({ name: room.name, temperature: room.temperature, temperatures: room.temperatures, zone: mainZoneOf(room, zones), thermostat: false }));
    // A zone without room sensors is known only by its thermostat.
    const alone = zones.filter((zone) => !listed.some((room) => room.zone === zone))
      .map((zone) => ({ name: zone.name, temperature: zone.temperature, temperatures: zone.temperatures, zone, thermostat: true }));
    const readings = [...listed, ...alone];
    this.silent = readings.filter(({ temperature }) => temperature.mark === 'unknown').map(({ name }) => name);
    this.rooms = readings.flatMap(({ temperature, ...room }) => {
      const value = valueOf(temperature);
      const target = valueOf(room.zone.target);
      return value === undefined ? [] : [{ ...room, temperature: value, gap: target ? gapTo(target, value) : 0, ...(target && { target }) }];
    });
    const limit = house.temperatureUnit === '°C' ? COMES_FORWARD / 1.8 : COMES_FORWARD;
    this.comesForward = Math.abs(this.furthest?.gap ?? 0) >= limit;
  }

  /** The room furthest from what is held. */
  get furthest(): RoomComfort | undefined {
    return this.rooms.toSorted((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  }
}
