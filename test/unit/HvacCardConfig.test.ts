import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/HvacCardConfig.ts';

const zone = { entity: 'climate.a' };

describe('parseConfig', () => {
  it('accepts several systems and zones', () => {
    const config = { type: 'custom:hvac-card', systems: [{ zones: [zone, { entity: 'climate.b' }] }, { zones: [zone] }] };
    expect(parseConfig(config)).toEqual(config);
  });

  it.each([
    ['nothing', null, 'no configuration'],
    ['no systems', { systems: [] }, 'at least one system'],
    ['a system without zones', { systems: [{}] }, 'at least one zone'],
    ['a zone that is not a thermostat', { systems: [{ zones: [{ entity: 'light.a' }] }] }, 'thermostat'],
    ['a weather source that is not weather', { weather: 'sun.sun', systems: [{ zones: [zone] }] }, 'weather entity'],
  ])('refuses %s with a message for the user', (_, config, message) => {
    expect(() => parseConfig(config)).toThrow(message);
  });
});
