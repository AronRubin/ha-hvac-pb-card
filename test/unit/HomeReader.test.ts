import { describe, expect, it } from 'vitest';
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
      hvac_action: 'heating', current_temperature: 68, temperature: 69, temperature_unit: '°F',
    }).zone('climate.a');
    const updatedAt = new Date(at);
    expect(zone).toEqual({
      activity: { mark: 'known', value: 'heating', updatedAt },
      temperature: { mark: 'known', value: 68, unit: '°F', updatedAt },
      target: { mark: 'known', value: 69, unit: '°F', updatedAt },
    });
  });

  it('never works out activity from the mode', () => {
    expect(home('heat', { current_temperature: 20 }).zone('climate.a').activity).toEqual({ mark: 'unknown' });
  });

  it('falls back to the home unit when the entity names none', () => {
    expect(home('heat', { current_temperature: 20 }).zone('climate.a').temperature).toMatchObject({ unit: '°C' });
  });

  it.each(['unavailable', 'unknown'])('knows nothing about a thermostat that is %s', (state) => {
    const zone = home(state, { hvac_action: 'heating', current_temperature: 20 }).zone('climate.a');
    expect(Object.values(zone).map(({ mark }) => mark)).toEqual(['unknown', 'unknown', 'unknown']);
  });

  it('knows nothing about an entity that does not exist', () => {
    expect(home('heat', {}).zone('climate.b').activity).toEqual({ mark: 'unknown' });
  });
});
