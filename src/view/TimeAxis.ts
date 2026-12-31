import { HOUR, MINUTE, SPAN } from '../analysis/Runs.ts';
import type { Formats } from '../Formats.ts';
import type { Series } from '../model/Series.ts';

export type Point = readonly [at: number, value: number];

export interface Mark {
  at: number;
  text: string;
}

/** Room at both ends of the card's own time axis. */
const SIDE = 16;

/** Turns moments into places across a drawing. */
export class TimeAxis {
  /** Twelve hours back and twelve ahead across the card. The chart and the rows share it, so the same moment is always in the same place. */
  static readonly day = (now: number, width: number): TimeAxis => new TimeAxis(now - SPAN, now + SPAN, SIDE, width - SIDE);

  readonly from: number;
  readonly to: number;
  readonly left: number;
  readonly right: number;

  constructor(from: number, to: number, left: number, right: number) {
    this.from = from;
    this.to = to;
    this.left = left;
    this.right = right;
  }

  x(at: number): number {
    return this.left + ((at - this.from) / (this.to - this.from)) * (this.right - this.left);
  }

  /** The moment at a place, kept within the axis. */
  at(x: number): number {
    return this.clamp(this.from + ((x - this.left) / (this.right - this.left)) * (this.to - this.from));
  }

  clamp(at: number): number {
    return Math.max(this.from, Math.min(this.to, at));
  }

  /** Every so many hours of the clock, leaving room around one moment that has a name of its own. */
  marks(formats: Formats, hours: number, named: number, room: number): Mark[] {
    const marks: Mark[] = [];
    // Quarter hours, because some places keep a clock that is not a whole number of hours from the rest.
    const quarter = 15 * MINUTE;
    for (let at = Math.ceil(this.from / quarter) * quarter; at <= this.to; at += quarter) {
      const minutes = formats.minutesOfDay(at);
      if (minutes % (hours * 60) === 0 && Math.abs(this.x(at) - this.x(named)) > room) marks.push({ at, text: formats.clock(minutes) });
    }
    return marks;
  }

  path(points: readonly Point[], y: (value: number) => number): string {
    return points.map(([at, value], n) => `${n ? 'L' : 'M'}${this.x(at).toFixed(1)} ${y(value).toFixed(1)}`).join('');
  }
}

/**
 * Values read at even steps and evened out with their neighbours, because most thermostats report whole degrees.
 * One list for each stretch that is known, so that a line never runs across a silence.
 */
export function sampled(read: (at: number) => number | undefined, from: number, to: number, step: number, reach: number): Point[][] {
  const stretches: Point[][] = [[]];
  const count = Math.floor((to - from) / step);
  for (let n = 0; n <= count; n++) {
    // Counted back from the end, so that the last value is always the present one.
    const at = to - (count - n) * step;
    const value = read(at);
    if (value !== undefined) (stretches.at(-1) as Point[]).push([at, value]);
    else if (stretches.at(-1)!.length) stretches.push([]);
  }
  return stretches.filter((points) => points.length > 1).map((points) => smooth(points, reach));
}

export const smooth = (points: readonly Point[], reach: number): Point[] =>
  points.map(([at], n) => {
    const near = points.slice(Math.max(0, n - reach), n + reach + 1);
    return [at, near.reduce((sum, [, value]) => sum + value, 0) / near.length];
  });

/** The last 12 hours of one series. */
export const lately = (series: Series<number>, now: number): Point[][] => sampled((at) => series.at(at), now - SPAN, now, HOUR / 6, 2);
