import { describe, expect, it } from 'vitest';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { tell } from './invented.ts';

const parts = async (id: string, change?: (s: Scenario) => Scenario) => {
  const { story } = await tell(id, change);
  return Object.fromEntries(story.parts.map(({ kind, name, says, state }) => [kind, [name, says, state]]));
};

describe('partsOf', () => {
  it('says what each part does, or how much of its life is left', async () => {
    expect(await parts('warming-up')).toMatchObject({
      burner: ['Burner', '100%', 'working'],
      air_conditioner: ['Cooling coil', 'Resting', 'resting'],
      humidifier: ['Humidifier pad', '72% left', 'worn'],
      filter: ['Filter', '8% left, due', 'due'],
      uv_lamp: ['UV lamp', '5% left, due', 'due'],
    });
  });

  it('never calls a part fine when it says nothing', async () => {
    expect((await parts('warming-up')).electrostatic_cell).toEqual(['Electrostatic cell', 'No reading', 'unknown']);
  });

  it('does not call equipment resting while the thermostat is silent', async () => {
    const { burner, air_conditioner } = await parts('silent');
    expect([burner, air_conditioner]).toEqual([['Burner', 'Not reporting', 'unknown'], ['Cooling coil', 'Not reporting', 'unknown']]);
  });

  it('puts the fault on the part it is about', async () => {
    expect((await parts('lockout')).burner).toEqual(['Burner', 'Fault', 'fault']);
  });

  it('marks an effort the owner gave as estimated', async () => {
    const { burner } = await parts('heating-evening', (scenario) => ({
      ...scenario,
      config: {
        house: {
          ...scenario.config.house,
          systems: scenario.config.house.systems.map((system) => ({
            ...system,
            parts: [{ type: 'burner' as const, effort_when_unreported: 40 }],
          })),
        },
      },
    }));
    expect(burner).toEqual(['Burner', 'about 40%', 'working']);
  });
});
