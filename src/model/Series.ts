export interface Point<T> {
  at: number;
  /** Undefined means unknown from here on, never "off" or zero. */
  value: T | undefined;
}

export interface Stretch<T> {
  from: number;
  to: number;
  value: T | undefined;
}

/** How one thing changed over time, oldest first. Each value holds until the next point. */
export class Series<T> {
  readonly points: readonly Point<T>[];

  constructor(points: readonly Point<T>[]) {
    this.points = points;
  }

  /** The value in force at a moment. Unknown before the first point. */
  at(time: number): T | undefined {
    let low = 0;
    let high = this.points.length - 1;
    let found: T | undefined;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const point = this.points[middle]!;
      if (point.at <= time) {
        found = point.value;
        low = middle + 1;
      } else high = middle - 1;
    }
    return found;
  }

  /** The time between two moments, cut wherever the value changes. Covers the whole span, unknown included. */
  stretches(from: number, to: number): Stretch<T>[] {
    const result: Stretch<T>[] = [];
    const add = (start: number, end: number, value: T | undefined) => {
      if (end <= start) return;
      const last = result.at(-1);
      if (last && last.value === value) last.to = end;
      else result.push({ from: start, to: end, value });
    };
    let time = from;
    let value = this.at(from);
    for (const point of this.points) {
      if (point.at <= from) continue;
      if (point.at >= to) break;
      add(time, point.at, value);
      time = point.at;
      value = point.value;
    }
    add(time, to, value);
    return result;
  }

  map<U>(change: (value: T) => U | undefined): Series<U> {
    return new Series(
      this.points.map(({ at, value }) => ({ at, value: value === undefined ? undefined : change(value) })),
    );
  }

  /** Combines two series into one that changes whenever either does. */
  with<U, V>(other: Series<U>, combine: (mine: T | undefined, theirs: U | undefined) => V | undefined): Series<V> {
    const times = [...new Set([...this.points, ...other.points].map(({ at }) => at))].sort((a, b) => a - b);
    return new Series(times.map((at) => ({ at, value: combine(this.at(at), other.at(at)) })));
  }

  /** Several series of the same thing as one that changes whenever any of them does. */
  static combined<T, V>(all: readonly Series<T>[], combine: (values: (T | undefined)[]) => V | undefined): Series<V> {
    const times = [...new Set(all.flatMap(({ points }) => points.map(({ at }) => at)))].sort((a, b) => a - b);
    return new Series(times.map((at) => ({ at, value: combine(all.map((series) => series.at(at))) })));
  }

  /** Several series of numbers as one. A silent one is left out, and only when all are is the result unknown. */
  static together(all: readonly Series<number>[], combine: (values: number[]) => number): Series<number> {
    return Series.combined(all, (each) => {
      const values = each.filter((value) => value !== undefined);
      return values.length ? combine(values) : undefined;
    });
  }

  static readonly mean = (all: readonly Series<number>[]): Series<number> =>
    all.length === 1 ? all[0]! : Series.together(all, (values) => values.reduce((sum, value) => sum + value, 0) / values.length);

  /** Time-weighted average of the known part, with the share of the span that was known. */
  static average(series: Series<number>, from: number, to: number): { value: number; known: number } | undefined {
    let total = 0;
    let time = 0;
    for (const stretch of series.stretches(from, to)) {
      if (stretch.value === undefined) continue;
      total += stretch.value * (stretch.to - stretch.from);
      time += stretch.to - stretch.from;
    }
    return time > 0 ? { value: total / time, known: time / (to - from) } : undefined;
  }

  /** The value that held for the middle of the known time, so short ramps at either end don't pull it. */
  static median(series: Series<number>, from: number, to: number): number | undefined {
    const known = series
      .stretches(from, to)
      .filter((s): s is Stretch<number> & { value: number } => s.value !== undefined)
      .sort((a, b) => a.value - b.value);
    let half = known.reduce((sum, s) => sum + s.to - s.from, 0) / 2;
    for (const stretch of known) {
      half -= stretch.to - stretch.from;
      if (half <= 0) return stretch.value;
    }
    return undefined;
  }
}
