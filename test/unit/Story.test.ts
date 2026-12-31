import { describe, expect, it } from 'vitest';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { scenarios } from '../../demo/scenarios/index.ts';
import { FlowFacts } from '../../src/picture/FlowFacts.ts';
import { tell } from './invented.ts';

const read = async (id: string, change?: (s: Scenario) => Scenario) => {
  const { story } = await tell(id, change);
  const { headline, verdict, tone } = story.firstRead;
  return { story, said: [headline, verdict, tone], open: [...story.comesForward], findings: story.findings.map(({ title }) => title) };
};

const withPast = (id: string, past: Scenario['entities'][string]['past']) => (scenario: Scenario): Scenario => ({
  ...scenario,
  entities: { ...scenario.entities, [id]: { ...scenario.entities[id]!, past } },
});

describe('Story', () => {
  it('calls ordinary heating usual and opens nothing', async () => {
    const { said, open, findings } = await read('heating-evening');
    expect(said).toEqual(['Heating, low', expect.stringMatching(/^Usual for \d+°$/), 'ok']);
    expect([open, findings]).toEqual([[], []]);
  });

  it('does not call the fan’s short run-on a fan run', async () => {
    const { home } = await tell('heating-evening');
    const { past } = home.scenario.entities['climate.downstairs']!;
    const { said } = await read('heating-evening', withPast('climate.downstairs', [...past, [0.02, 'heat_cool', { ...past.at(-1)![2], hvac_action: 'idle' }]]));
    expect(said[0]).toBe('Heating just ended');
  });

  it('brings the hours ahead forward before a cold night', async () => {
    const { story, open } = await read('cold-night');
    expect(open).toEqual(['chart']);
    expect(story.turningPoint!.temperature).toBeLessThan(10);
  });

  it('names the room that is off', async () => {
    const { story, open } = await read('cooling');
    expect(open).toEqual(['comfort']);
    expect(story.comfort.furthest).toMatchObject({ name: 'Bedroom', gap: 4 });
  });

  it('puts a fault first and expects no runs from equipment that has stopped', async () => {
    const { story, said, findings } = await read('lockout');
    expect(said).toEqual(['Stopped by a fault', expect.stringMatching(/^Since /), 'fault']);
    expect(findings).toEqual([expect.stringMatching(/^Furnace locked out since /)]);
    expect(story.shown.ahead.every(({ call }) => call === undefined)).toBe(true);
  });

  it('never presents silence as rest', async () => {
    const { story, said, findings } = await read('silent');
    expect(said).toEqual(['No word from the thermostat', expect.stringMatching(/^Last seen /), 'unknown']);
    expect(findings).toHaveLength(1);
    expect(new FlowFacts(story)).toMatchObject({ silent: true, moving: undefined, mode: undefined });
  });

  it('does not call a thermostat silent when it only leaves out what it is doing', async () => {
    const { said, findings } = await read('only-a-thermostat', withPast('climate.hallway', [[20, 'heat', { current_temperature: 19.6 }]]));
    expect(said).toEqual(['Activity not reported', '', 'plain']);
    expect(findings).toEqual([]);
  });

  it('puts poor air above comfort while there is a way in', async () => {
    const { story, said, open } = await read('smoke');
    expect(said).toEqual(['Fan only', 'Poor air outside', 'warning']);
    expect(open[0]).toBe('air');
    expect(story.air.particles!.level).toBe('poor');
  });

  it('points at a window that is open while heating, unless it is on purpose', async () => {
    expect((await read('window-open')).findings).toEqual(['Bedroom window is open']);
    const { story } = await tell('window-open');
    story.house.openings[0]!.onPurpose = true;
    const again = new (story.constructor as typeof import('../../src/analysis/Story.ts').Story)(story.house, [], story.now, story.formats);
    expect(again.findings).toEqual([]);
    expect(again.firstRead.verdict).toBe('Windows open on purpose');
  });

  it('gives no verdict on the air without sensors, but counts filter passes', async () => {
    const { story } = await read('no-air-sensors');
    expect(story.air.sensed).toBe(false);
    expect(story.filterPasses).toBeGreaterThan(1);
  });

  it('claims nothing about usual without a week to learn from', async () => {
    const { story, said } = await read('only-a-thermostat');
    expect(said).toEqual(['Heating', '', 'plain']);
    expect(story.shown.ahead.every(({ call }) => call === undefined)).toBe(true);
  });

  it('does not judge an outdoor index whose scale it does not know', async () => {
    const { story } = await read('smoke', (scenario) => ({
      ...scenario,
      config: { house: { ...scenario.config.house, outdoor_air: [{ entity: 'sensor.outdoor_index' }] } },
    }));
    expect(story.air.alsoOutdoors).toMatchObject([{ now: 172 }]);
    expect(story.air.alsoOutdoors[0]!.level).toBeUndefined();
    expect(story.air.outdoors).toBeUndefined();
  });

  it('lets the index speak for the air outside, wherever particles stand in the list', async () => {
    const { story, findings } = await read('smoke');
    expect(story.house.outdoorAir.map(({ scale }) => scale)).toEqual(['pm25', 'unknown', 'us_aqi']);
    expect(story.air.outdoors).toMatchObject({ scale: 'us_aqi', now: 172, level: 'poor' });
    expect(story.air.alsoOutdoors).toMatchObject([{ scale: 'pm25', now: 86, level: 'poor' }, { name: 'Outdoor PM10', now: 112 }]);
    expect(findings).toContain('Bedroom window is open');
    expect(new FlowFacts(story).outdoorAir).toEqual({ text: 'AQI 172', level: 'poor' });
  });

  it('lets particles stand in while the index is silent', async () => {
    const { story } = await read('smoke', withPast('sensor.outdoor_index', [[24, 'unavailable']]));
    expect(story.air.outdoors).toMatchObject({ scale: 'pm25', now: 86 });
    expect(new FlowFacts(story).outdoorAir!.text).toBe('PM2.5 86');
  });

  it('judges particles on an hour, not on one reading', async () => {
    const { story } = await read('heating-evening', withPast('sensor.living_room_particles', [[24, '4'], [0.05, '180']]));
    expect(story.air.particles!.level).not.toBe('poor');
  });

  it('opens at most two things by itself', async () => {
    for (const { id } of scenarios) {
      const { open, findings } = await read(id);
      expect(open.length + findings.length, id).toBeLessThanOrEqual(2);
    }
  });
});

describe('WeekLine', () => {
  it('expects more work when it is colder, and never more than the maximum', async () => {
    const { line } = await tell('heating-evening');
    const work = [40, 20, 0, -60].map((t) => line.expected('heat', t)!);
    expect(work).toEqual(work.toSorted((a, b) => a - b));
    expect(work.at(-1)).toBe(1);
  });

  it('notices when the last hours took far more than the week suggests', async () => {
    const { story, line } = await tell('resting');
    expect(line.verdict('heat')).toBe('usual');
    const busy = await tell('resting', (scenario) => {
      const past = scenario.entities['climate.downstairs']!.past;
      const output = scenario.entities['sensor.furnace_output']!.past;
      const hold = { ...past.at(-1)![2], hvac_action: 'heating' };
      const changed = withPast('climate.downstairs', [...past.filter(([ago]) => ago > 6), [6, 'heat_cool', hold]])(scenario);
      return withPast('sensor.furnace_output', [...output.filter(([ago]) => ago > 6), [6, '100']])(changed);
    });
    expect(busy.line.verdict('heat')).toBe('more');
    expect(story.firstRead.tone).toBe('ok');
    expect(busy.story.firstRead).toMatchObject({ tone: 'warning', verdict: expect.stringMatching(/^Harder than usual/) });
  });
});

describe('Story.heldBy', () => {
  it('runs from the start of the chart to the next change, without gaps or repeats', async () => {
    const { story, now } = await tell('heating-evening');
    const held = story.heldBy(story.zones[0]!);
    expect(held.at(-1)!.to).toBeGreaterThan(now);
    held.slice(1).forEach(({ from, low, high }, n) => {
      expect(from).toBe(held[n]!.to);
      expect([low, high]).not.toEqual([held[n]!.low, held[n]!.high]);
    });
  });
});

describe('SystemStory.expected', () => {
  it('names the call and how long it should take', async () => {
    const { story } = await tell('cold-night');
    expect(story.shown.expected).toMatchObject({ call: 'heat' });
    expect(story.shown.expected!.duration).toBeGreaterThan(0);
  });

  it('expects nothing without a week to go by', async () => {
    expect((await tell('only-a-thermostat')).story.shown.expected).toBeUndefined();
  });
});
