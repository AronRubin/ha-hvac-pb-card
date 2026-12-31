import { describe, expect, it } from 'vitest';
import { Story } from '../../src/analysis/Story.ts';
import { scenarios } from '../../demo/scenarios/index.ts';
import { AirRow } from '../../src/view/AirRow.ts';
import { ComfortRow } from '../../src/view/ComfortRow.ts';
import { HumidityRow } from '../../src/view/HumidityRow.ts';
import { TimeAxis } from '../../src/view/TimeAxis.ts';
import { renderRecent } from '../../src/view/Trend.ts';
import { tell } from './invented.ts';

/** The same moment in a house without rooms that measure anything. */
const without = async (story: Story): Promise<Story> => new Story({ ...story.house, rooms: [] }, [], undefined, story.now, story.formats);

describe('AirRow', () => {
  it('stays readable when neither the air nor the filter reports anything', async () => {
    const { story } = await tell('offline');
    const row = new AirRow(story);
    expect([row.title, row.note]).toEqual(['No air sensor', '']);
  });

  it('draws the air outside, and says so, when nothing measures the air indoors', async () => {
    const { story } = await tell('cooling');
    const inside = new AirRow(story).trend!;
    expect(inside.edge).toBe('good to 9 µg');
    const bare = new AirRow(await without(story)).trend!;
    expect(bare.edge).toBe('outside, good to 50');
    expect(bare.series).toBe(story.air.outdoors!.past);
  });
});

describe('every row', () => {
  it.each(scenarios.map(({ id }) => id))('has words in %s', async (id) => {
    const { story } = await tell(id);
    const rows = [new ComfortRow(story), new AirRow(story), ...(story.humidity ? [new HumidityRow(story)] : [])];
    for (const row of rows) {
      expect(row.title).not.toBe('');
      expect(() => [row.note, row.detail(300), renderRecent(row.trend, TimeAxis.day(story.now, 400), story.now)]).not.toThrow();
    }
  });
});
