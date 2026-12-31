import { describe, expect, it } from 'vitest';
import { scenarios } from '../../demo/scenarios/index.ts';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { StandInHome } from '../../demo/stand-in/StandInHome.ts';
import { HomeSearch } from '../../src/home-assistant/HomeSearch.ts';
import type { PartConfig } from '../../src/HvacCardConfig.ts';
import { valueOf } from '../../src/model/Reading.ts';
import { FlowFacts } from '../../src/picture/FlowFacts.ts';
import { tell } from './invented.ts';

const play = (id: string) => scenarios.find((s) => s.id === id)!.play();
const found = (scenario: Scenario) => new HomeSearch(new StandInHome(scenario, { day: new Date(2026, 0, 10) })).equipment(['climate.downstairs']);

/** The heat pump home at a moment when its thermostat lists this equipment, or none at all. */
const running = (equipment_running: string | undefined, more: Record<string, unknown> = {}, parts?: PartConfig[]) =>
  tell('heat-pump', (scenario) => {
    const { 'climate.downstairs': climate } = scenario.entities;
    const [, state, attributes] = climate!.past.at(-1)!;
    const { equipment_running: _, ...rest } = attributes!;
    const past = [...climate!.past, [0.01, state, { ...rest, hvac_action: 'heating', ...(equipment_running !== undefined && { equipment_running }), ...more }]] as Scenario['entities'][string]['past'];
    const { house } = scenario.config;
    return {
      ...scenario, entities: { ...scenario.entities, 'climate.downstairs': { ...climate!, past } },
      ...(parts && { config: { house: { ...house, systems: [{ ...house.systems[0]!, parts }] } } }),
    };
  });
const said = ({ story }: Awaited<ReturnType<typeof running>>) =>
  Object.fromEntries(story.parts.filter(({ kind }) => ['heat_pump', 'electric_heater', 'burner'].includes(kind)).map(({ name, says, state }) => [name, state === 'unknown' ? '?' : says]));

describe('a heat pump with backup heat', () => {
  it('shows the pump at work and the backup at rest', async () => {
    const now = await running('heatPump,fan');
    expect(said(now)).toEqual({ 'Heat pump': 'Working', 'Backup heat': 'Resting' });
    expect(now.story.firstRead.headline).toBe('Heating');
    expect(new FlowFacts(now.story)).toMatchObject({ outdoorUnit: 'heating' });
  });

  it('says when backup heat joins in, and when it works alone', async () => {
    const [both, alone] = await Promise.all([running('heatPump,auxHeat1,fan'), running('auxHeat1,fan')]);
    expect([both, alone].map(({ story }) => story.firstRead.headline)).toEqual(['Heating with backup heat', 'Heating on backup heat']);
    expect(said(alone)).toEqual({ 'Heat pump': 'Resting', 'Backup heat': 'Working' });
    expect(new FlowFacts(alone.story).outdoorUnit).toBe('resting');
  });

  it('claims neither when nothing says which one heats', async () => {
    const now = await running(undefined);
    expect(said(now)).toEqual({ 'Heat pump': '?', 'Backup heat': '?' });
    expect(now.story.firstRead.headline).toBe('Heating');
    expect(new FlowFacts(now.story).outdoorUnit).toBe('unknown');
    expect(new FlowFacts(now.story).heaters.get('electric_heater')!.on).toBeUndefined();
  });

  it('needs no such answer from a pump that is the only heater', async () => {
    const now = await running(undefined, {}, [{ type: 'heat_pump', speeds: 'one' }]);
    expect(said(now)).toEqual({ 'Heat pump': 'Working' });
    expect(valueOf(now.house.systems[0]!.effort.heat)).toBe(1);
  });

  it('cools and defrosts with the same unit', async () => {
    const [cooling, defrosting] = await Promise.all([running('compCool1,fan', { hvac_action: 'cooling' }), running(undefined, { hvac_action: 'defrosting' })]);
    expect(said(cooling)).toEqual({ 'Heat pump': 'Working', 'Backup heat': 'Resting' });
    expect([cooling, defrosting].map(({ story }) => new FlowFacts(story).outdoorUnit)).toEqual(['cooling', 'defrosting']);
    expect(said(defrosting)).toEqual({ 'Heat pump': 'Defrosting', 'Backup heat': '?' });
  });

  it('counts a furnace beside it as backup too', async () => {
    const now = await running('auxHeat1,fan', {}, [{ type: 'burner' }, { type: 'heat_pump' }]);
    expect(said(now)).toEqual({ 'Heat pump': 'Resting', 'Backup heat': 'Working' });
  });

  it('takes the effort of whichever is at work, now and before', async () => {
    const { house } = await running('auxHeat1,fan', {}, [{ type: 'heat_pump', speeds: 'two' }, { type: 'electric_heater', speeds: 'one' }]);
    const { effort, efforts, heaters } = house.systems[0]!;
    expect(heaters.map(({ kind, backup }) => [kind, backup])).toEqual([['heat_pump', false], ['electric_heater', true]]);
    expect(valueOf(effort.heat)).toBe(1);
    expect(efforts.heat.points.at(-1)!.value).toBe(1);
    expect(efforts.heat.points.some(({ value }) => value === 0.65)).toBe(true);
  });
});

describe('what the thermostat’s integration says about heaters', () => {
  it('ticks a heat pump, and leaves its backup to the owner', () => {
    expect(found(play('heat-pump'))).toMatchObject({ heat: 'heat pump', parts: [{ type: 'heat_pump' }, { type: 'humidifier' }] });
  });

  it('finds an electric furnace and its numbered stages', async () => {
    expect(found(play('electric-furnace')).parts).toContainEqual({ type: 'electric_heater', effort: 'sensor.electric_heat_stage' });
    const { house, story } = await tell('electric-furnace');
    expect(new Set(house.systems[0]!.efforts.heat.points.map(({ value }) => value && Math.round(value * 3)))).toEqual(new Set([undefined, 2, 3]));
    expect(story.parts[0]).toMatchObject({ name: 'Electric heater', state: 'working' });
  });

  it('gives a Carrier heat pump the outdoor unit’s percentage', () => {
    const scenario = play('electric-furnace');
    const own = (key: string) => ({ origin: { platform: 'ha_carrier', key, device: 'equipment' }, past: [[24, '0']] as [number, string][] });
    const entities = {
      ...scenario.entities, 'sensor.outdoor_unit': { ...own('odu_var'), attributes: { unit_of_measurement: '%' } },
      'select.heat_source': { ...own('heat_source'), attributes: { options: ['electric heat only', 'heat pump only', 'system in control'] } },
    };
    const { heat, parts } = found({ ...scenario, entities });
    expect(heat).toBe('heat pump');
    expect(parts.slice(0, 2)).toEqual([{ type: 'electric_heater', effort: 'sensor.electric_heat_stage' }, { type: 'heat_pump', speeds: 'many', effort: 'sensor.outdoor_unit' }]);
  });
});
