import type { House } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import { gapTo, type Target } from '../model/ZoneReadings.ts';

export interface RoomComfort {
  name: string;
  temperature: number;
  gap: number;
}

/** A room this far off, in °F, comes forward. Smaller gaps are ordinary between rooms. */
const COMES_FORWARD = 3;

/** Every room that reports, against what its main zone holds. */
export class Comfort {
  readonly target?: Target;
  readonly rooms: RoomComfort[];
  /** Rooms that are set up but silent. */
  readonly silent: string[];
  readonly comesForward: boolean;

  constructor(house: House) {
    const zone = house.systems[0]!.zones[0]!;
    const target = valueOf(zone.target);
    if (target) this.target = target;
    // Without room sensors, the thermostat stands for the room it hangs in.
    const listed = house.rooms.filter(({ temperature }) => temperature.mark !== 'unknown' || temperature.changedAt);
    const readings = listed.length ? listed : [{ name: zone.name, temperature: zone.temperature }];
    this.silent = readings.filter(({ temperature }) => temperature.mark === 'unknown').map(({ name }) => name);
    this.rooms = readings.flatMap(({ name, temperature }) => {
      const value = valueOf(temperature);
      return value === undefined ? [] : [{ name, temperature: value, gap: target ? gapTo(target, value) : 0 }];
    });
    const limit = house.temperatureUnit === '°C' ? COMES_FORWARD / 1.8 : COMES_FORWARD;
    this.comesForward = Math.abs(this.furthest?.gap ?? 0) >= limit;
  }

  /** The room furthest from what is held. */
  get furthest(): RoomComfort | undefined {
    return this.rooms.toSorted((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  }
}
