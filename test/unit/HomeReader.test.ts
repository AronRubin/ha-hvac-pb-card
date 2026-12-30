import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/HvacCardConfig.ts';
import { HomeReader } from '../../src/home-assistant/HomeReader.ts';
import type { HomeAssistant } from '../../src/home-assistant/types.ts';

const at = '2026-01-10T19:30:00.000Z';

const home = (state: string, attributes: Record<string, unknown>) =>
  new HomeReader({
    states: { 'climate.a': { entity_id: 'climate.a', state, attributes, last_changed: at, last_updated: at } },
    config: { unit_system: { temperature: '°C' } },
  } as unknown as HomeAssistant);

describe('HomeReader.zone', () => {
  it('reads activity, temperature and target with their unit and age', () => {
    const zone = home('heat', {
      hvac_action: 'heating', current_temperature: 68, temperature: 68.9, temperature_unit: '°F',
    }).zone('climate.a');
    const updatedAt = new Date(at);
    expect(zone).toMatchObject({
      activity: { mark: 'known', value: 'heating', updatedAt },
      temperature: { mark: 'known', value: 20, unit: '°C', updatedAt },
      target: { mark: 'known', value: { low: expect.closeTo(20.5), high: expect.closeTo(20.5) }, unit: '°C', updatedAt },
    });
  });

  it('reads a held range as its two ends', () => {
    const { target } = home('heat_cool', { temperature: null, target_temp_low: 19, target_temp_high: 25 }).zone('climate.a');
    expect(target).toMatchObject({ mark: 'known', value: { low: 19, high: 25 } });
  });

  it('never works out activity from the mode', () => {
    expect(home('heat', { current_temperature: 20 }).zone('climate.a')).toMatchObject({ reporting: true, activity: { mark: 'unknown' } });
  });

  it('falls back to the home unit when the entity names none', () => {
    expect(home('heat', { current_temperature: 20 }).zone('climate.a').temperature).toMatchObject({ unit: '°C' });
  });

  it.each(['unavailable', 'unknown'])('knows nothing about a thermostat that is %s', (state) => {
    const zone = home(state, { hvac_action: 'heating', current_temperature: 20 }).zone('climate.a');
    expect([zone.activity, zone.temperature, zone.target].map(({ mark }) => mark)).toEqual(['unknown', 'unknown', 'unknown']);
  });

  it('knows nothing about an entity that does not exist', () => {
    expect(home('heat', {}).zone('climate.b').activity).toEqual({ mark: 'unknown' });
  });
});

describe('HomeReader.house', () => {
  const at = '2026-01-10T19:30:00.000Z';
  const entity = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes, last_changed: at, last_updated: at });
  const house = (states: Record<string, object>, extra: object) =>
    new HomeReader({ states, config: { unit_system: { temperature: '°F' } } } as unknown as HomeAssistant).house(
      parseConfig({ systems: [{ zones: [{ entity: 'climate.a' }], ...(extra as { system?: object }).system }], ...extra }),
    );
  const heating = entity('heat', { hvac_action: 'heating' });

  it('converts a room sensor in another unit', () => {
    const { rooms } = house({ 'climate.a': heating, 'sensor.r': entity('20', { unit_of_measurement: '°C' }) }, { rooms: [{ name: 'Room', temperature: 'sensor.r' }] });
    expect(rooms[0]!.temperature).toMatchObject({ value: 68, unit: '°F' });
  });

  it('marks an assumed effort as estimated, and only while the source runs', () => {
    const system = { parts: [{ type: 'burner', effort: 'sensor.e', effort_when_unreported: 35 }] };
    expect(house({ 'climate.a': heating, 'sensor.e': entity('unknown') }, { system }).systems[0]!.effort.heat).toMatchObject({ mark: 'estimated', value: 0.35 });
    expect(house({ 'climate.a': heating, 'sensor.e': entity('80') }, { system }).systems[0]!.effort.heat).toMatchObject({ mark: 'known', value: 0.8 });
    expect(house({ 'climate.a': entity('heat', { hvac_action: 'idle' }) }, { system }).systems[0]!.effort.heat).toEqual({ mark: 'unknown' });
  });

  it('never reads a silent window or fault as closed or fine', () => {
    const { openings, systems } = house(
      { 'climate.a': heating, 'binary_sensor.w': entity('unavailable'), 'binary_sensor.f': entity('unknown') },
      { openings: [{ entity: 'binary_sensor.w' }], system: { faults: [{ entity: 'binary_sensor.f' }] } },
    );
    expect([openings[0]!.open.mark, systems[0]!.faults[0]!.present.mark]).toEqual(['unknown', 'unknown']);
  });

  it('asks a humidifier what it does, not whether it is switched on', () => {
    const system = { parts: [{ type: 'humidifier', entity: 'humidifier.h' }] };
    const { systems } = house({ 'climate.a': heating, 'humidifier.h': entity('on', { action: 'idle' }) }, { system });
    expect(systems[0]!.humidifiers[0]!.running).toMatchObject({ value: false });
  });
});
