import { describe, expect, it } from 'vitest';
import { HumidityBand } from '../../src/analysis/HumidityBand.ts';

describe('HumidityBand', () => {
  it.each([[70, 30, 50], [30, 30, 40], [5, 20, 30], [-15, 10, 20], [-40, 5, 15]])('at %i °F suits %i to %i%%', (coldest, low, high) => {
    expect(new HumidityBand(coldest, '°F')).toEqual({ low, high });
  });

  it('gives the same answer in °C', () => {
    expect(new HumidityBand(-15, '°C').high).toBeCloseTo(new HumidityBand(5, '°F').high);
  });

  it('does not call dry air a problem in severe cold, where more would condense', () => {
    const severe = new HumidityBand(-20, '°F');
    expect([12, 19, 24].map((humidity) => severe.judge(humidity))).toEqual(['good', 'high for the cold', 'high for the cold']);
    expect(new HumidityBand(40, '°F').judge(19)).toBe('dry');
  });

  it('falls back to the usual advice without a forecast', () => {
    const usual = new HumidityBand(undefined, '°F');
    expect([25, 45, 55, 65].map((humidity) => usual.judge(humidity))).toEqual(['dry', 'good', 'a little damp', 'damp']);
  });
});
