import { describe, expect, it } from 'vitest';
import { FlowFacts } from '../../src/picture/FlowFacts.ts';
import { tell } from './invented.ts';

describe('FlowFacts.daylight', () => {
  const under = async (attributes?: Record<string, unknown>) => {
    const { story } = await tell('heating-evening');
    const { sun: _, ...weather } = story.house.weather;
    Object.assign(story.house, { weather: { ...weather, ...(attributes && { sun: attributes }) } });
    return new FlowFacts(story);
  };

  it.each([[-30, false, 'night'], [2, true, 'dawn'], [30, true, 'day'], [2, false, 'dusk']])('follows the sun at %i°, rising: %s', async (elevation, rising, expected) => {
    expect((await under({ elevation, rising })).daylight).toBe(expected);
  });

  it('falls back to the clock when the home has no sun', async () => {
    expect(['night', 'dawn', 'day', 'dusk']).toContain((await under()).daylight);
  });

  it('knows that the sun has set while the sky is still light', async () => {
    expect(await under({ elevation: -4, rising: false })).toMatchObject({ daylight: 'dusk', sunUp: false });
  });
});
