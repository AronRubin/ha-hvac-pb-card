import { describe, expect, it } from 'vitest';
import { scenarios } from '../../demo/scenarios/index.ts';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { StandInHome } from '../../demo/stand-in/StandInHome.ts';
import { HomeReader } from '../../src/home-assistant/HomeReader.ts';
import { HomeSearch } from '../../src/home-assistant/HomeSearch.ts';
import { PastStates } from '../../src/home-assistant/PastStates.ts';
import { presetIn, stageIn } from '../../src/home-assistant/ThermostatAttributes.ts';
import type { HomeAssistant } from '../../src/home-assistant/types.ts';
import { valueOf } from '../../src/model/Reading.ts';
import { tell } from './invented.ts';

const play = (id: string) => scenarios.find((s) => s.id === id)!.play();
const searchIn = (scenario: Scenario) => new HomeSearch(new StandInHome(scenario, { day: new Date(2026, 0, 10) }));
const thermostat = ['climate.downstairs'];

describe('what a thermostat lists in its attributes', () => {
  it.each([
    ['auxHeat1,fan', 1, 0, 0], ['auxHeat2,fan', 2, 0, 0], ['auxHeat1,auxHeat2,fan', 2, 0, 0], ['compCool2,fan', 0, 0, 2],
    ['heatPump,fan', 0, 1, 0], ['heatPump2,auxHeat1,fan', 1, 2, 0], ['fan', 0, 0, 0], ['', 0, 0, 0], [undefined, undefined, undefined, undefined],
  ])('reads the stages in "%s"', (equipment_running, ...stages) => {
    expect((['heating', 'heat pump', 'cooling'] as const).map((call) => stageIn({ equipment_running }, call))).toEqual(stages);
  });

  it.each(['none', 'temp', 'hold', 'NoHold', 'HoldUntil', 'PermanentHold', 'TemporaryHold', 'temporary', 'permanent', 'next_transition'])('does not take "%s" for a named setting', (preset_mode) => {
    expect(presetIn({ preset_mode })).toBeUndefined();
  });

  it.each([['away_indefinitely', 'away_indefinitely'], ['sleep', 'sleep'], ['VacationHold', 'vacation']])('keeps "%s" as a named setting', (preset_mode, name) => {
    expect(presetIn({ preset_mode })).toBe(name);
  });
});

describe('an ecobee', () => {
  it('has its humidifier found, and its heat left for the owner to say', () => {
    expect(searchIn(play('ecobee')).equipment(thermostat)).toEqual({
      parts: [{ type: 'air_conditioner' }, { type: 'humidifier', entity: 'humidifier.downstairs' }], faults: [], tested: false, heat: 'not said',
    });
  });

  it('has its room sensors offered by name, though they are in no area, and not its estimated CO₂', () => {
    expect(searchIn(play('ecobee')).rooms(thermostat).map(({ room }) => room)).toEqual([
      { name: 'Bedroom', temperature: ['sensor.bedroom_temperature'] }, { name: 'Nursery', temperature: ['sensor.nursery_temperature'] },
    ]);
  });

  it('puts a room sensor with the area of the same name', () => {
    const scenario = play('ecobee');
    const rooms = searchIn({ ...scenario, areas: { ...scenario.areas, nap: 'nursery' } }).rooms(thermostat);
    expect(rooms.map(({ room: { name } }) => name)).toEqual(['nursery', 'Bedroom']);
  });

  it('leaves the weather to a source with an hourly forecast, and its ventilator timer and indoor index alone', () => {
    const search = searchIn(play('ecobee'));
    expect(search.weathers).toMatchObject([{ entity: 'weather.home', hourly: true }, { entity: 'weather.downstairs', hourly: false }]);
    expect(search.exhaustFans).toEqual([]);
    expect(search.outdoorAir).toEqual([]);
  });

  it('is known by its heat pump settings, and then not shown as an air conditioner too', () => {
    const scenario = play('ecobee');
    const { heat, parts } = searchIn({ ...scenario, entities: { ...scenario.entities, 'switch.aux': { origin: { platform: 'ecobee', key: 'aux_heat_only', device: 'equipment' }, attributes: {}, past: [[24, 'off']] } } }).equipment(thermostat);
    expect([heat, parts.map(({ type }) => type)]).toEqual(['heat pump', ['heat_pump', 'humidifier']]);
  });

  it('has its second stage read as full and its first as an estimate', async () => {
    const { house, now, story } = await tell('ecobee');
    const { effort, efforts, effortsEstimated, levels, zones } = house.systems[0]!;
    const running = [...efforts.heat.points].filter(({ value }) => value !== undefined);
    expect(new Set(running.map(({ value }) => value))).toEqual(new Set([0.65, 1]));
    for (const { at, value } of running) expect(effortsEstimated.heat.at(at)).toBe(value !== 1);
    expect(levels).toEqual({ heat: 'stages', cool: 'none' });
    expect(story.firstRead.headline).toBe(valueOf(effort.heat) === 1 ? 'Heating, high' : 'Heating, low');
    expect(valueOf(effort.heat)).toBe(efforts.heat.at(now));
    expect(zones[0]!.preset).toBeUndefined();
  });

  it('does not guess a second stage from having seen only the first', async () => {
    const once = (scenario: Scenario): Scenario => {
      const { 'climate.downstairs': climate } = scenario.entities;
      const past = climate!.past.map(([ago, state, more]) => [ago, state, { ...more, equipment_running: String(more?.equipment_running).replace('auxHeat2', 'auxHeat1') }] as Scenario['entities'][string]['past'][number]);
      return { ...scenario, entities: { ...scenario.entities, 'climate.downstairs': { ...climate!, past } } };
    };
    const { house, story } = await tell('ecobee', once);
    expect([house.systems[0]!.effort.heat.mark, house.systems[0]!.levels.heat, story.firstRead.headline]).toEqual(['unknown', 'none', 'Heating']);
  });
});

describe('a Honeywell', () => {
  it('has its fan and humidifier ticked, without taking "allowed to run" for running', async () => {
    const search = searchIn(play('honeywell'));
    expect(search.equipment(thermostat)).toEqual({
      parts: [{ type: 'air_conditioner' }, { type: 'fan' }, { type: 'humidifier' }], faults: [], tested: false, heat: 'not said',
    });
    expect(search.saysWhenItRuns('humidifier.downstairs_humidifier')).toBe(false);
    const chosen = (scenario: Scenario): Scenario => {
      const { house } = scenario.config;
      return { ...scenario, config: { house: { ...house, systems: [{ ...house.systems[0]!, parts: [{ type: 'humidifier', entity: 'humidifier.downstairs_humidifier' }] }] } } };
    };
    const { house, story } = await tell('honeywell', chosen);
    expect(house.systems[0]!.humidifiers[0]!.running).toMatchObject({ mark: 'unknown' });
    expect(story.parts).toMatchObject([{ kind: 'humidifier', state: 'unknown' }]);
  });

  it('offers its outdoor temperature without calling it a sensor on the equipment', () => {
    const search = searchIn(play('honeywell'));
    expect(search.outdoorTemperatures(thermostat)).toMatchObject([{ entity: 'sensor.downstairs_outdoor_temperature', onEquipment: false }]);
    expect(search.rooms(thermostat)).toEqual([]);
  });

  const at = '2026-01-10T19:30:00.000Z';
  const zone = (now: Record<string, unknown>, ...before: Record<string, unknown>[]) => {
    const past = new PastStates();
    past.replace(new Map([['climate.a', before.map((attributes, n) => ({ at: Date.parse(at) - (before.length - n) * 60_000, state: 'heat', attributes }))]]));
    const states = { 'climate.a': { entity_id: 'climate.a', state: 'heat', attributes: now, last_changed: at, last_updated: at } };
    return new HomeReader({ states, config: { unit_system: { temperature: '°F' } } } as unknown as HomeAssistant, past).zone('climate.a');
  };

  it('is not believed about its fan when it never says whether it heats', () => {
    const { activity, activities } = zone({ hvac_action: 'fan' }, {}, { hvac_action: 'fan' }, {});
    expect(activity.mark).toBe('unknown');
    expect(activities.points.every(({ value }) => value === undefined)).toBe(true);
  });

  it('is believed about its fan when it also says that it heats', () => {
    expect(zone({ hvac_action: 'fan' }, { hvac_action: 'heating' }, {}).activity).toMatchObject({ value: 'fan' });
    expect(zone({ hvac_action: 'fan' }).activity).toMatchObject({ value: 'fan' });
  });
});

describe('a two-stage Carrier', () => {
  it('has its air conditioner work by the outdoor unit’s status, because it has no percentage', () => {
    const { parts } = searchIn(play('two-stage')).equipment(thermostat);
    expect(parts).toContainEqual({ type: 'air_conditioner', effort: 'sensor.outdoor_unit' });
    expect(parts).toContainEqual({ type: 'burner', speeds: 'many', effort: 'sensor.furnace_output' });
  });

  it('prefers the percentage of a unit that varies its speed', () => {
    const scenario = play('two-stage');
    const varies: Scenario['entities'][string] = { origin: { platform: 'ha_carrier', key: 'odu_var', device: 'equipment' }, attributes: { unit_of_measurement: '%' }, past: [[24, '0']] };
    for (const entities of [{ 'sensor.a': varies, ...scenario.entities }, { ...scenario.entities, 'sensor.z': varies }])
      expect(searchIn({ ...scenario, entities }).equipment(thermostat).parts).toContainEqual({ type: 'air_conditioner', speeds: 'many', effort: expect.stringMatching(/^sensor\.[az]$/) });
  });

  it('has its low stage estimated, its high stage read as full, and both named', async () => {
    const { house, story } = await tell('two-stage');
    const { efforts, effortsEstimated, levels } = house.systems[0]!;
    const running = efforts.cool.points.filter(({ value }) => value !== undefined);
    expect(new Set(running.map(({ value }) => value))).toEqual(new Set([0.65, 1]));
    for (const { at, value } of running) expect(effortsEstimated.cool.at(at)).toBe(value !== 1);
    expect(levels.cool).toBe('stages');
    expect(story.firstRead.headline).toBe('Cooling, high');
    expect(story.parts.find(({ kind }) => kind === 'air_conditioner')!.says).toBe('On high');
  });
});

describe('a room sensor that reports through the thermostat', () => {
  it('is offered as a room, once, whatever the integration', () => {
    const scenario = play('honeywell');
    const reads = (key: string) => ({ origin: { platform: 'lyric', key, device: 'accessory' }, attributes: { friendly_name: `Den Sensor ${key}`, device_class: 'temperature' }, past: [[24, '70']] as [number, string][] });
    const home = new StandInHome({
      ...scenario, devices: { ...scenario.devices, accessory: { name: 'Den Sensor', maker: 'Honeywell' } },
      entities: { ...scenario.entities, 'sensor.den': reads('room_temperature'), 'sensor.den_average': reads('room_average_temperature') },
    });
    home.devices.accessory!.via_device_id = 'equipment';
    expect(new HomeSearch(home).rooms(thermostat).map(({ room }) => room)).toEqual([{ name: 'Den', temperature: ['sensor.den'] }]);
  });
});
