import { describe, expect, it } from 'vitest';
import { Series } from '../../src/model/Series.ts';
import { MINUTE, series } from './invented.ts';

const numbers = series([10, 1], [20, undefined], [30, 5]);

describe('Series', () => {
  it('holds each value until the next, and knows nothing before the first', () => {
    expect([5, 10, 19, 25, 90].map((minute) => numbers.at(minute * MINUTE))).toEqual([undefined, 1, 1, undefined, 5]);
  });

  it('covers a whole span, unknown time included', () => {
    expect(numbers.stretches(0, 40 * MINUTE).map(({ from, to, value }) => [from / MINUTE, to / MINUTE, value])).toEqual([
      [0, 10, undefined], [10, 20, 1], [20, 30, undefined], [30, 40, 5],
    ]);
  });

  it('averages only what was known, and says how much that was', () => {
    expect(Series.average(numbers, 0, 40 * MINUTE)).toEqual({ value: 3, known: 0.5 });
    expect(Series.average(numbers, 0, 5 * MINUTE)).toBeUndefined();
  });

  it('takes the middle by time, so a short ramp does not count', () => {
    expect(Series.median(series([0, 100], [2, 600], [20, 0]), 0, 21 * MINUTE)).toBe(600);
  });
});
