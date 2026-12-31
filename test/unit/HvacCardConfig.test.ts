import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/HvacCardConfig.ts';

const zone = { entity: 'climate.a' };
const systems = [{ zones: [zone] }];

describe('parseConfig', () => {
  it.each([
    ['several systems and zones', { version: 1, systems: [{ zones: [zone, { entity: 'climate.b' }] }, { zones: [zone] }] }],
    ['a house without a thermostat yet', { systems: [] }],
    ['one sensor or a list of them for a room', { systems, rooms: [{ name: 'A', temperature: 'sensor.a', humidity: ['sensor.b', 'sensor.c'] }] }],
    ['a heater in the room of another zone', { systems: [...systems, { kind: 'space_heater', zone: 'climate.a', zones: [{ entity: 'climate.b', abbreviation: 'B2' }] }] }],
    ['a part and settings it does not know', { systems: [{ zones: [zone], parts: [{ type: 'boiler', entity: 5 }], new: 1 }], newer: true }],
  ])('accepts %s and leaves it as it is', (_, house) => {
    const config = { type: 'custom:hvac-card', house };
    expect(parseConfig(config)).toEqual(config);
  });

  it.each([
    ['nothing', null, 'no configuration'],
    ['settings without a house', { systems }, 'under "house"'],
    ['settings of a newer card', { house: { version: 2, systems } }, 'newer version'],
    ['a house without systems', { house: {} }, 'must be a list'],
    ['a system without zones', { house: { systems: [{}] } }, 'at least one zone'],
    ['a zone that is not a thermostat', { house: { systems: [{ zones: [{ entity: 'light.a' }] }] } }, 'thermostat'],
    ['an abbreviation that is a word', { house: { systems: [{ zones: [{ ...zone, abbreviation: 'Living' }] }] } }, 'up to 4'],
    ['a kind of equipment it cannot draw', { house: { systems: [{ kind: 'boiler', zones: [zone] }] } }, 'space_heater or wall_unit'],
    ['a part without a type', { house: { systems: [{ zones: [zone], parts: [{}] }] } }, 'air_conditioner'],
    ['speeds it does not know', { house: { systems: [{ zones: [zone], parts: [{ type: 'burner', speeds: 3 }] }] } }, 'one, two, many'],
    ['a room without a name', { house: { systems, rooms: [{ temperature: 'sensor.a' }] } }, 'needs a "name"'],
    ['a room sensor that is no entity', { house: { systems, rooms: [{ name: 'A', co2: ['sensor.a', 'b'] }] } }, '"co2"'],
    ['a scale it cannot judge', { house: { systems, outdoor_air: [{ entity: 'sensor.a', scale: 'caqi' }] } }, 'Leave it out'],
    ['a volume of nothing', { house: { volume: 0, systems } }, 'above 0'],
    ['a weather source that is not weather', { house: { weather: 'sun.sun', systems } }, 'weather entity'],
  ])('refuses %s with a message for the user', (_, config, message) => {
    expect(() => parseConfig(config)).toThrow(message);
  });
});
