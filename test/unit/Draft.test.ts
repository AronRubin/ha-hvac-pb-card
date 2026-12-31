import { describe, expect, it } from 'vitest';
import type { HvacCardConfig } from '../../src/HvacCardConfig.ts';
import { Draft } from '../../src/setup/Draft.ts';

const freeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};
const stored = freeze({
  type: 'custom:hvac-card',
  grid_options: { columns: 6 },
  house: { version: 1, later: { kept: true }, systems: [{ zones: [{ entity: 'climate.a' }], parts: [{ type: 'boiler', heat: 5 }, { type: 'filter', washable: true }] }] },
}) as unknown as HvacCardConfig;

describe('Draft', () => {
  it('changes one setting of a frozen configuration and keeps all it does not know', () => {
    const next = new Draft(stored).set(['house', 'systems', 0, 'parts', 1, 'remaining'], 'sensor.a');
    expect(next.config).toEqual({
      ...stored,
      house: { ...stored.house, systems: [{ zones: [{ entity: 'climate.a' }], parts: [{ type: 'boiler', heat: 5 }, { type: 'filter', washable: true, remaining: 'sensor.a' }] }] },
    });
    expect(JSON.stringify(stored)).not.toContain('sensor.a');
  });

  it('starts a list with its first item and drops it with its last', () => {
    const one = new Draft(stored).add(['house', 'rooms'], { name: 'A' });
    expect(one.house.rooms).toEqual([{ name: 'A' }]);
    expect('rooms' in one.remove(['house', 'rooms'], 0).house).toBe(false);
  });

  it('keeps the list of systems even when the last one goes', () => {
    expect(new Draft(stored).remove(['house', 'systems'], 0).house.systems).toEqual([]);
  });

  it.each([undefined, '', []])('takes a setting away when it is set to %j', (nothing) => {
    expect('later' in new Draft(stored).set(['house', 'later'], nothing).house).toBe(false);
  });
});
