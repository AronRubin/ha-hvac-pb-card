import { describe, expect, it } from 'vitest';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { HOUR, Runs } from '../../src/analysis/Runs.ts';
import { FlowFacts } from '../../src/picture/FlowFacts.ts';
import { Airflow } from '../../src/picture/cutaway/Furnace.ts';
import { ZoneRooms } from '../../src/picture/cutaway/ZoneRooms.ts';
import { doneFor } from '../../src/model/ZoneReadings.ts';
import { tell } from './invented.ts';

const withPast = (id: string, past: Scenario['entities'][string]['past']) => (scenario: Scenario): Scenario => ({
  ...scenario,
  entities: { ...scenario.entities, [id]: { ...scenario.entities[id]!, past: [...scenario.entities[id]!.past, ...past] } },
});
/** The latest thing a thermostat said, with other words for what it does. */
const saying = (scenario: Scenario, id: string, more: Record<string, unknown>) => ({ ...scenario.entities[id]!.past.at(-1)![2], ...more });
const drawn = (value: unknown): string => JSON.stringify(value, (_, part) => (typeof part === 'function' ? undefined : part));

describe('doneFor', () => {
  it('is what any of the zones asks for, and unknown rather than resting while one is silent', () => {
    expect(doneFor(['resting', 'heating'])).toBe('heating');
    expect(doneFor([undefined, 'heating'])).toBe('heating');
    expect(doneFor([undefined, 'resting'])).toBeUndefined();
    expect(doneFor(['off', 'resting'])).toBe('resting');
  });
});

describe('zones on one furnace', () => {
  it('count its work once, however many of them ask', async () => {
    const { story, now } = await tell('four-zones');
    expect(story.systems).toHaveLength(1);
    const { runs, system } = story.shown;
    const heating = runs.runs.filter(({ call }) => call === 'heat');
    const each = system.zones.map(({ activities }) => activities.stretches(now - 12 * HOUR, now).filter(({ value }) => value === 'heating').reduce((sum, { from, to }) => sum + to - from, 0));
    expect(each.reduce((a, b) => a + b, 0)).toBeGreaterThan(Runs.duration(heating));
    expect(Math.max(...each)).toBeLessThan(Runs.duration(heating));
    expect(Runs.duration(heating)).toBeLessThan(12 * HOUR);
  });

  it('get warm air only where one asks for it', async () => {
    const { zones } = new FlowFacts((await tell('two-zones')).story);
    expect(zones).toMatchObject([{ name: 'Downstairs', floor: 'lower', kind: 'living' }, { name: 'Upstairs', floor: 'upper', kind: 'bedroom', gap: { cold: true, text: '−3°' }, air: { mode: 'heat' } }]);
    expect(zones[0]!.air).toBeUndefined();
  });

  it('judge each room by its own main zone', async () => {
    const { story } = await tell('two-zones', (scenario) => withPast('climate.upstairs', [[0.01, 'heat_cool', saying(scenario, 'climate.upstairs', { target_temp_low: 60 })]])(scenario));
    expect(story.comfort.rooms.map(({ name, zone, gap }) => [name, zone.name, gap])).toEqual([['Living room', 'Downstairs', 0], ['Bedroom', 'Upstairs', 0], ['Study', 'Downstairs', 0]]);
  });

  it('are not called resting while one of them is silent', async () => {
    const { story } = await tell('two-zones', (scenario) => withPast('climate.downstairs', [[1, 'heat_cool', saying(scenario, 'climate.downstairs', { hvac_action: 'idle' })]])(
      withPast('climate.upstairs', [[1, 'unavailable']])(scenario)));
    expect(story.shown.activity).toBeUndefined();
    expect(story.findings.map(({ title }) => title)).toEqual(['Upstairs thermostat silent for 1 h']);
    expect(new FlowFacts(story).silent).toBe(true);
  });
});

describe('several systems', () => {
  it('are named in the first read only where they differ', async () => {
    const said = async (id: string, change?: (s: Scenario) => Scenario) => (await tell(id, change)).story.firstRead.headline;
    expect(await said('two-furnaces')).toBe('Downstairs heating, low');
    expect(await said('heating-and-cooling')).toBe('Downstairs heating, Upstairs cooling');
    const rest = (scenario: Scenario) => withPast('climate.downstairs', [[1, 'heat_cool', saying(scenario, 'climate.downstairs', { hvac_action: 'idle' })]])(withPast('sensor.furnace_airflow', [[1, '0']])(scenario));
    expect(await said('two-furnaces', rest)).toBe('Resting');
    expect(await said('two-furnaces', withPast('climate.upstairs', [[1, 'unavailable']]))).toBe('Downstairs heating, no word from Upstairs');
  });

  it('show the equipment a fault is about, then what works, then what someone chose', async () => {
    const { again } = await tell('two-furnaces');
    expect(again().shown.system.name).toBe('Downstairs');
    expect(again('climate.upstairs').shown.system.name).toBe('Upstairs');
    const { story } = await tell('two-furnaces', withPast('binary_sensor.upstairs_furnace_lockout', [[1, 'on']]));
    expect(story.shown.system.name).toBe('Upstairs');
    expect(story.firstRead).toMatchObject({ headline: 'Downstairs heating, Upstairs stopped by a fault', tone: 'fault' });
    expect(story.parts.find(({ state }) => state === 'fault')).toBeDefined();
    expect(story.systems[0]!.stopped).toBe(false);
  });

  it('say what a heater does without a furnace doing it', async () => {
    const { story, again } = await tell('space-heater');
    expect(story.firstRead).toMatchObject({ headline: 'Study heater heating', verdict: '' });
    expect(story.shown.system.name).toBe('Downstairs');
    expect(again('climate.study_heater').shown.system.name).toBe('Downstairs');
  });

  it('get air in the colour of their own equipment', async () => {
    const { zones } = new FlowFacts((await tell('heating-and-cooling')).story);
    expect(zones.map(({ served, air }) => [served, air?.mode])).toEqual([[true, 'heat'], [false, 'cool']]);
  });
});

describe('equipment in a room', () => {
  const factsOf = async (id: string, change?: (s: Scenario) => Scenario) => new FlowFacts((await tell(id, change)).story);
  const systems = (change: (all: Scenario['config']['house']['systems']) => Scenario['config']['house']['systems']) => (scenario: Scenario): Scenario =>
    ({ ...scenario, config: { ...scenario.config, house: { ...scenario.config.house, systems: change(scenario.config.house.systems) } } });

  it('adds no room where another zone heats that room too, and leaves its temperature alone', async () => {
    const facts = await factsOf('space-heater');
    expect(facts.zones).toEqual([]);
    expect(facts).toMatchObject({ central: true, indoors: '69°', units: [{ id: 'climate.study_heater', zone: 'climate.downstairs', kind: 'space_heater', air: { mode: 'heat' } }] });
    expect(facts.units[0]!.rows).toEqual([
      { name: 'Study heater', says: 'Heating', state: 'working' }, { name: 'Measures', says: '70°', state: 'resting' }, { name: 'Holds', says: '72°', state: 'resting' },
    ]);
    expect(facts.description).toContain('Heater in the room in Downstairs: Study heater, heating');
  });

  it('has a room of its own when nothing says otherwise, or when the zone is gone', async () => {
    for (const zone of [{}, { zone: 'climate.gone' }, { zone: 'climate.study_heater' }]) {
      const { zones, units } = await factsOf('space-heater', systems(([furnace, heater]) => [furnace!, { kind: heater!.kind!, zones: heater!.zones, ...zone }]));
      expect(zones.map(({ name }) => name)).toEqual(['Downstairs', 'Study heater']);
      expect(units[0]!.zone).toBe('climate.study_heater');
    }
  });

  it('leaves the middle of a house without ducts empty', async () => {
    const facts = await factsOf('no-ducts');
    expect(facts).toMatchObject({ central: false, moving: false, statuses: [] });
    expect([...facts.parts]).toEqual([]);
    expect(facts.outdoorUnit).toBeUndefined();
    expect(facts.units.map(({ name, kind, air }) => [name, kind, air?.mode])).toEqual([['Living room', 'wall_unit', 'heat'], ['Bedroom', 'wall_unit', undefined], ['Workshop', 'space_heater', undefined]]);
    expect(facts.units[1]!.rows.slice(0, 2)).toMatchObject([{ name: 'Bedroom', says: 'Resting' }, { name: 'Shared heat pump', says: 'Working' }]);
  });

  it('is never called resting while it is silent', async () => {
    const { units } = await factsOf('space-heater', withPast('climate.study_heater', [[0.1, 'unavailable']]));
    expect(units[0]).toMatchObject({ silent: true, rows: [{ says: 'Not reporting', state: 'unknown' }] });
    expect(units[0]!.air).toBeUndefined();
  });

  it('blows into its room itself, so there is no vent over it', async () => {
    const facts = await factsOf('no-ducts');
    const rooms = new ZoneRooms(facts, new Airflow(facts));
    expect(drawn(rooms.vents())).not.toContain('rect');
    expect(rooms.spots.map(({ unit: { name } }) => name).sort()).toEqual(['Bedroom', 'Living room', 'Workshop']);
  });
});

describe('ZoneRooms', () => {
  const windowsOf = async (id: string, change?: (s: Scenario) => Scenario) => {
    const facts = new FlowFacts((await tell(id, change)).story);
    return { facts, rooms: new ZoneRooms(facts, new Airflow(facts)) };
  };

  it('opens the window of the room it is in, and no other', async () => {
    const { facts, rooms } = await windowsOf('four-zones');
    expect(facts.zones.map(({ window }) => window)).toEqual(['none', 'none', 'open', 'none']);
    // A blown curtain has pleats; a hanging one has not.
    expect(rooms.windows.map((window) => drawn(window.render()).includes('#c4a473'))).toEqual([true, false]);
  });

  it('draws no window at all while nobody knows whose is open', async () => {
    const { facts, rooms } = await windowsOf('four-zones', (scenario) => ({
      ...scenario, config: { ...scenario.config, house: { ...scenario.config.house, openings: [{ entity: 'binary_sensor.bedroom_window', name: 'Side door' }] } },
    }));
    expect(facts.openSomewhere).toBe(true);
    expect(facts.description).toContain('A window is open');
    expect(rooms.windows).toEqual([]);
  });

  it('finds the zone of a window by the room in its name', async () => {
    const { facts } = await windowsOf('two-zones', (scenario) => withPast('binary_sensor.bedroom_window', [[1, 'on']])(scenario));
    expect(facts.zones.map(({ window }) => window)).toEqual(['none', 'open']);
  });
});
