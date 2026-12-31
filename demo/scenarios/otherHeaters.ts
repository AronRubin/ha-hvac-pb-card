import type { PartConfig } from '../../src/HvacCardConfig.ts';
import type { Scenario, ScenarioEntity } from './Scenario.ts';

type Row = ScenarioEntity['past'][number];

const withParts = (home: Scenario, parts: PartConfig[], entities: Scenario['entities']): Scenario => {
  const { house } = home.config;
  return { ...home, config: { house: { ...house, systems: house.systems.map(({ faults: _, ...system }) => ({ ...system, parts })) } }, entities };
};

/** The ecobee home with a heat pump instead of a furnace. Electric heat joins in when the pump alone is not enough. */
export function heatPump(home: Scenario): Scenario {
  const { 'climate.downstairs': climate } = home.entities;
  const past = climate!.past.map(([ago, state, more]): Row => {
    const running = String(more?.equipment_running ?? '').replace('auxHeat2', 'heatPump,auxHeat1').replace(/^auxHeat1/, 'heatPump');
    return [ago, state, { ...more, equipment_running: running }];
  });
  return withParts(home, [{ type: 'heat_pump' }, { type: 'electric_heater', speeds: 'one' }, { type: 'fan' }, { type: 'filter' }], {
    ...home.entities,
    'climate.downstairs': { ...climate!, past },
    'switch.aux_heat_only': { origin: { platform: 'ecobee', key: 'aux_heat_only', device: 'equipment' }, attributes: { friendly_name: 'Aux heat only' }, past: [[24, 'off']] },
  });
}

/** An electric furnace on a Carrier thermostat, which numbers its stages from 0 to 3. */
export function electricFurnace(home: Scenario): Scenario {
  const { 'sensor.furnace_output': output, ...entities } = home.entities;
  const past = output!.past.map(([ago, percent]): Row => [ago, String(Math.ceil((Number(percent) / 100) * 3))]);
  return withParts(home, [{ type: 'electric_heater', effort: 'sensor.electric_heat_stage' }, { type: 'fan', airflow: 'sensor.furnace_airflow' }, { type: 'filter', remaining: 'sensor.furnace_filter' }], {
    ...entities,
    'sensor.electric_heat_stage': { origin: { platform: 'ha_carrier', key: 'electric_heat_stage', device: 'equipment' }, attributes: { friendly_name: 'Electric heat stage', state_class: 'measurement' }, past },
    'select.heat_source': { origin: { platform: 'ha_carrier', key: 'heat_source', device: 'equipment' }, attributes: { friendly_name: 'Heat source', options: ['electric heat only', 'system in control'] }, past: [[24, 'system in control']] },
  });
}
