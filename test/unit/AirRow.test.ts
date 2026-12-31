import { describe, expect, it } from 'vitest';
import { scenarios } from '../../demo/scenarios/index.ts';
import { AirRow } from '../../src/view/AirRow.ts';
import { ComfortRow } from '../../src/view/ComfortRow.ts';
import { HumidityRow } from '../../src/view/HumidityRow.ts';
import { tell } from './invented.ts';

describe('AirRow', () => {
  it('stays readable when neither the air nor the filter reports anything', async () => {
    const { story } = await tell('offline');
    const row = new AirRow(story);
    expect([row.title, row.note]).toEqual(['No air sensor', '']);
  });
});

describe('every row', () => {
  it.each(scenarios.map(({ id }) => id))('has words in %s', async (id) => {
    const { story } = await tell(id);
    const rows = [new ComfortRow(story), new AirRow(story), ...(story.humidity ? [new HumidityRow(story)] : [])];
    for (const row of rows) {
      expect(row.title).not.toBe('');
      expect(() => [row.note, row.detail(300), row.scale(160)]).not.toThrow();
    }
  });
});
