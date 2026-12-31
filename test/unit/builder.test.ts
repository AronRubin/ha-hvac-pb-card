import { describe, expect, it } from 'vitest';
import { HEATINGS, PLAIN, STARTS, TROUBLES, WEATHERS, ZONE_COUNTS, fromQuery, settle, toQuery, type Blueprint } from '../../demo/builder/Blueprint.ts';
import { buildHouse } from '../../demo/builder/buildHouse.ts';
import { toYaml } from '../../demo/builder/yaml.ts';
import { StandInHome } from '../../demo/stand-in/StandInHome.ts';
import { parseConfig } from '../../src/HvacCardConfig.ts';

const mentioned = (value: unknown): string[] =>
  typeof value === 'string' ? (/^[a-z_]+\.[a-z0-9_]+$/.test(value) ? [value] : []) : typeof value === 'object' && value !== null ? Object.values(value).flatMap(mentioned) : [];

const check = (blueprint: Blueprint) => {
  const home = buildHouse(blueprint);
  parseConfig({ type: 'custom:hvac-card', ...home.config });
  const { states } = new StandInHome(home);
  for (const id of mentioned(home.config)) expect(states, toQuery(blueprint)).toHaveProperty([id]);
  expect(home.config.house.systems.length, toQuery(blueprint)).toBeGreaterThan(0);
  return home;
};

describe('the house builder', () => {
  it.each(HEATINGS)('builds every house with %s heating, in all weather and with every trouble', (heating) => {
    for (const weather of WEATHERS) for (const trouble of TROUBLES) for (const zones of heating === 'none' ? [1 as const] : ZONE_COUNTS)
      for (const cooling of heating === 'gas' ? [true, false] : [true]) {
        const more = zones % 2 === 0;
        check({ ...PLAIN, heating, weather, trouble, zones, cooling, addition: more, spaceHeater: more, wallUnit: !more, sensors: !more, humidifier: more });
        check({ ...PLAIN, heating, weather, trouble, zones, cooling, addition: !more, spaceHeater: !more, wallUnit: more, sensors: more, uvLamp: true, electrostaticCell: true });
      }
  }, 60_000);

  it('builds the houses to start from', () => STARTS.forEach(({ blueprint }) => check(blueprint)));

  it('never leaves a house without equipment, and keeps what is ruled out for later', () => {
    const chosen: Blueprint = { ...PLAIN, heating: 'none', zones: 4, trouble: 'lockout' };
    expect(settle(chosen)).toMatchObject({ wallUnit: true, zones: 1, trouble: 'none', cooling: false });
    expect(settle({ ...chosen, heating: 'gas' })).toMatchObject({ wallUnit: false, zones: 4, trouble: 'lockout' });
  });

  it('comes back from its own address, and ignores what it does not know', () => {
    for (const { blueprint } of STARTS) expect(fromQuery(new URLSearchParams(toQuery(blueprint)))).toEqual(blueprint);
    expect(toQuery(PLAIN)).toBe('');
    expect(fromQuery(new URLSearchParams('heating=coal&zones=5&cooling=maybe'))).toEqual({ ...PLAIN, cooling: false });
  });

  it('writes settings as YAML, with quotes only where they are needed', () => {
    expect(toYaml({ type: 'custom:hvac-card', house: { version: 1, rooms: [], systems: [{ zones: [{ entity: 'climate.study', name: 'Study: north' }], parts: [{ type: 'fan' }] }] } })).toBe(`type: custom:hvac-card
house:
  version: 1
  systems:
    - zones:
        - entity: climate.study
          name: "Study: north"
      parts:
        - type: fan`);
  });
});
