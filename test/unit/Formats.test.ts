import { describe, expect, it } from 'vitest';
import { Formats } from '../../src/Formats.ts';

describe('Formats', () => {
  it('writes the clock the way the user reads it', () => {
    const [twelve, twentyFour] = [new Formats({ hour12: true }), new Formats({ hour12: false })];
    expect([0, 390, 720, 1320].map((m) => twelve.clock(m))).toEqual(['midnight', '6:30 am', 'noon', '10 pm']);
    expect([0, 390, 720, 1320].map((m) => twentyFour.clock(m))).toEqual(['00:00', '06:30', '12:00', '22:00']);
  });

  it('uses the time zone of the home when asked to', () => {
    expect(new Formats({ hour12: false, timeZone: 'Asia/Kolkata' }).time(Date.UTC(2026, 0, 10, 12))).toBe('17:30');
  });

  it('writes signs, ranges and durations', () => {
    const formats = new Formats();
    expect([formats.gap(3.2), formats.gap(-4), formats.gap(-0.2), formats.degrees(-4.4)]).toEqual(['+3°', '−4°', '0°', '−4°']);
    expect([formats.range(69, 77), formats.range(20, 20)]).toEqual(['69–77°', '20°']);
    expect([45, 60, 95].map((m) => formats.duration(m * 60_000))).toEqual(['45 min', '1 h', '1 h 35 min']);
  });
});
