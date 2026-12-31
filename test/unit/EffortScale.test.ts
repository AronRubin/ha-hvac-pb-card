import { describe, expect, it } from 'vitest';
import { EffortScale } from '../../src/home-assistant/EffortScale.ts';
import type { SourceConfig } from '../../src/HvacCardConfig.ts';

const says = (...states: string[]) => states.map((state) => ({ state, attributes: {} }));
const scale = (more: Partial<SourceConfig>, unit: string | undefined, ...seen: string[]) =>
  new EffortScale({ type: 'air_conditioner', effort: 'sensor.e', ...more }, 'cooling', unit, says(...seen));
const shares = (of: EffortScale, ...states: string[]) => says(...states).map((moment) => of.shareIn(moment));

describe('EffortScale', () => {
  it('takes percent as it is, and nothing as not said', () => {
    const percent = scale({}, '%', '41');
    expect(shares(percent, '41', '0', '120', 'unknown')).toEqual([0.41, undefined, 1, undefined]);
    expect(percent.levels).toBe('amount');
  });

  it.each([
    ['a two-stage Carrier', 'low', 'high'], ['a multi-stage Carrier', 'Stage 1', 'Stage 2'], ['Venstar', 'first_stage', 'second_stage'],
  ])('reads the stages of %s', (_, low, high) => {
    const stages = scale({}, undefined, low, high);
    expect(shares(stages, low, high, 'off', 'on', 'idle')).toEqual([undefined, 1, undefined, undefined, undefined]);
    expect([stages.levels, stages.speeds]).toEqual(['stages', 'two']);
  });

  it('knows from "low" that there is more, but not from a first stage', () => {
    expect([scale({}, undefined, 'low').speeds, scale({}, undefined, 'low').levels]).toEqual(['two', 'stages']);
    expect([scale({}, undefined, 'Stage 1').speeds, scale({}, undefined, 'Stage 1').levels]).toEqual([undefined, 'none']);
    expect(scale({ speeds: 'two' }, undefined, 'Stage 1').levels).toBe('stages');
  });

  it('gives no word for a unit that says only that it is on', () => {
    expect(scale({ speeds: 'two' }, undefined, 'on', 'off').levels).toBe('none');
    expect(scale({}, undefined, 'high').levels).toBe('none');
  });

  it('estimates the stages between the first and the highest', () => {
    const five = scale({ speeds: 'many' }, undefined, 'Stage 1', 'Stage 4');
    expect(shares(five, 'Stage 1', 'Stage 4')).toEqual([0.25, 1]);
    expect([five.guesses, five.levels]).toEqual([true, 'amount']);
  });

  it('needs the maximum of any other unit, and raises it once more was seen twice', () => {
    expect([shares(scale({}, 'Hz', '40', '80'), '40'), scale({}, 'Hz', '40', '80').levels]).toEqual([[undefined], 'none']);
    const known = scale({ max_effort: 80 }, 'Hz', '40', '100', '100', '300');
    expect(shares(known, '50', '100')).toEqual([0.5, 1]);
    expect(known.levels).toBe('amount');
  });
});
