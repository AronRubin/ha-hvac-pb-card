import type { House, OutdoorAir, Room } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import { Series } from '../model/Series.ts';
import { HOUR } from './Runs.ts';

export type Level = 'good' | 'fair' | 'poor';

/**
 * No body sets limits for the air in a home, so these are borrowed, and the card names their source.
 * Particles and the index: US EPA breakpoints (40 CFR 58, Appendix G, 2024), made for outdoor air.
 * CO₂: German Environment Agency, 2008. It tells how much fresh air people get, not whether the air is clean.
 */
export const LIMITS = {
  particles: [9, 35.4],
  co2: [1000, 2000],
  us_aqi: [50, 100],
} as const;

const levelOf = (value: number, [good, fair]: readonly [number, number]): Level =>
  value <= good ? 'good' : value <= fair ? 'fair' : 'poor';

export interface Judged {
  value: number;
  level: Level;
  room?: string;
}

/** How clean the air is, and what is helping or harming it. No sensor means no verdict. */
export class AirLevels {
  /** The room with the most fine particles, averaged over the last hour so that cooking is not a verdict. */
  readonly particles?: Judged;
  readonly co2?: Judged;
  readonly outdoors?: Judged & { scale: 'us_aqi' | 'pm25'; past: Series<number> };
  /** An outdoor reading on a scale the card does not know. Shown, never judged. */
  readonly outdoorsUnjudged?: number;
  readonly openings: { open: string[]; onPurpose: boolean; known: boolean; listed: number };
  readonly exhaust: { running: string[]; known: boolean; listed: number };

  constructor(house: House, now: number) {
    const particles = worst(house.rooms, (room) =>
      room.particles.mark === 'unknown'
        ? undefined
        : (Series.average(room.particlesPast, now - HOUR, now)?.value ?? room.particles.value),
    );
    if (particles) this.particles = { ...particles, level: levelOf(particles.value, LIMITS.particles) };
    const co2 = worst(house.rooms, (room) => valueOf(room.co2));
    if (co2) this.co2 = { ...co2, level: levelOf(co2.value, LIMITS.co2) };

    const outdoors = pickOutdoors(house.outdoorAir);
    const value = outdoors && valueOf(outdoors.value);
    if (outdoors && value !== undefined) {
      if (outdoors.scale === 'unknown') this.outdoorsUnjudged = value;
      else
        this.outdoors = {
          value,
          scale: outdoors.scale,
          past: outdoors.past,
          level: levelOf(value, outdoors.scale === 'pm25' ? LIMITS.particles : LIMITS.us_aqi),
        };
    }

    const open = house.openings.filter((opening) => valueOf(opening.open));
    this.openings = {
      open: open.map(({ name }) => name),
      onPurpose: open.length > 0 && open.every(({ onPurpose }) => onPurpose),
      known: house.openings.every((opening) => opening.open.mark !== 'unknown'),
      listed: house.openings.length,
    };
    this.exhaust = {
      running: house.exhaustFans.filter((fan) => valueOf(fan.running)).map(({ name }) => name),
      known: house.exhaustFans.every((fan) => fan.running.mark !== 'unknown'),
      listed: house.exhaustFans.length,
    };
  }

  /** Whether any sensor lets the card say something about the air itself. */
  get sensed(): boolean {
    return !!(this.particles || this.co2 || this.outdoors);
  }

  /** Poor air outdoors with a way in, or poor air already indoors. */
  get urgent(): boolean {
    return this.particles?.level === 'poor' || (this.outdoors?.level === 'poor' && this.openings.open.length > 0);
  }
}

/** A reading of particles beats any index, because it compares directly with indoors. */
const pickOutdoors = (all: OutdoorAir[]): OutdoorAir | undefined => {
  const reporting = all.filter(({ value }) => value.mark !== 'unknown');
  return ['pm25', 'us_aqi', 'unknown'].map((scale) => reporting.find((air) => air.scale === scale)).find(Boolean);
};

function worst(rooms: Room[], read: (room: Room) => number | undefined): { value: number; room: string } | undefined {
  return rooms
    .map((room) => ({ value: read(room), room: room.name }))
    .filter((r): r is { value: number; room: string } => r.value !== undefined)
    .sort((a, b) => b.value - a.value)[0];
}
