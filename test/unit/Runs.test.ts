import { describe, expect, it } from 'vitest';
import { Runs } from '../../src/analysis/Runs.ts';
import type { SystemReadings } from '../../src/model/House.ts';
import { Series } from '../../src/model/Series.ts';
import type { Activity } from '../../src/model/ZoneReadings.ts';
import { MINUTE, series } from './invented.ts';

const runs = (activities: Series<Activity>, more: Partial<SystemReadings> = {}, to = 300) =>
  new Runs(
    { zones: [{ activities }], activities, airflows: new Series([]), efforts: { heat: new Series([]), cool: new Series([]) }, ...more } as unknown as SystemReadings,
    0,
    to * MINUTE,
  );
const short = ({ runs: all }: Runs) => all.map(({ call, from, to }) => [call, from / MINUTE, to / MINUTE]);

describe('Runs', () => {
  it('follows the call from start to end', () => {
    expect(short(runs(series([0, 'resting'], [20, 'heating'], [50, 'resting'], [200, 'cooling'])))).toEqual([['heat', 20, 50], ['cool', 200, 300]]);
  });

  it('does not end a run at a short gap in the data', () => {
    const all = runs(series([0, 'heating'], [20, undefined], [30, 'heating'], [40, 'resting']));
    expect(short(all)).toEqual([['heat', 0, 40]]);
    expect(all.silences).toEqual([]);
  });

  it('sees through the moment of idling some equipment reports when it comes back', () => {
    expect(short(runs(series([0, 'heating'], [20, undefined], [23, 'resting'], [24, 'heating'], [40, 'resting'])))).toEqual([['heat', 0, 40]]);
  });

  it('keeps two runs apart when the pause was reported', () => {
    expect(short(runs(series([0, 'heating'], [20, 'resting'], [24, 'heating'], [40, 'resting'])))).toHaveLength(2);
  });

  it('leaves a long gap unknown instead of guessing', () => {
    const all = runs(series([0, 'heating'], [20, undefined], [80, 'heating'], [90, 'resting']));
    expect(short(all)).toEqual([['heat', 0, 20], ['heat', 80, 90]]);
    expect(all.silences).toEqual([{ from: 20 * MINUTE, to: 80 * MINUTE }]);
  });

  it('counts the short run-on of the fan as the tail of the run, and a fan left on as its own run', () => {
    const all = runs(series([0, 'heating'], [20, 'fan'], [23, 'resting'], [100, 'heating'], [120, 'fan'], [200, 'resting']));
    expect(short(all)).toEqual([['heat', 0, 23], ['heat', 100, 120], ['fan', 120, 200]]);
    expect(all.runs[0]!.steps.map(({ kind }) => kind)).toEqual(['working', 'run-on']);
  });

  it('notices moving air while the thermostat calls itself idle', () => {
    expect(short(runs(series([0, 'resting']), { airflows: series([0, 0], [60, 500], [120, 0]), maxAirflow: 1000 }))).toEqual([['fan', 60, 120]]);
  });

  it('cuts a run into steps where the work level changes', () => {
    const all = runs(series([0, 'heating'], [60, 'resting']), {
      efforts: { heat: series([0, 0.4], [30, 1], [60, undefined]), cool: new Series([]) },
      airflows: series([0, 0], [2, 700], [30, 1000], [60, 0]),
      maxAirflow: 1000,
    });
    expect(all.runs[0]!.steps).toMatchObject([{ effort: 0.4, flow: 0.7, to: 30 * MINUTE }, { effort: 1, flow: 1 }]);
  });
});
