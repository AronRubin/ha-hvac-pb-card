import type { HouseDescription, SystemConfig } from '../../src/HvacCardConfig.ts';
import { inventHouse, type HouseOptions } from './InventedHouse.ts';
import type { Scenario, ScenarioEntity } from './Scenario.ts';

type Row = ScenarioEntity['past'][number];

export interface InventedZone {
  id: string;
  name: string;
  /** What it holds, above or below the house's own schedule. */
  holds?: number;
  /** How far its rooms are from what it holds while nothing runs, by hours ago. */
  off?: [hoursAgo: number, degrees: number][];
  /** Whether it asks for a run, counted back from the latest, which is 0. */
  asks: (run: number) => boolean;
}

const CLIMATE = 'climate.downstairs';

/** Splits the one zone of an invented home into several that share its furnace. A run that nobody asks for is the first zone's. */
export function onOneFurnace(home: Scenario, zones: readonly InventedZone[], more: Partial<Omit<HouseDescription, 'systems'>> = {}): Scenario {
  const { [CLIMATE]: climate, ...others } = home.entities;
  const { past, attributes, ...rest } = climate!;
  const working = (row: Row | undefined) => row?.[2]?.hvac_action === 'heating' || row?.[2]?.hvac_action === 'cooling';
  const starts = past.filter((row, n) => working(row) && !working(past[n - 1])).length;
  const thermostats = zones.map((zone, n) => {
    let run = starts;
    const lived = past.map((row, at): Row => {
      const [ago, state, said] = row;
      if (working(row) && !working(past[at - 1])) run--;
      if (!said) return row;
      const asks = zone.asks(run) || (n === 0 && !zones.some((one) => one.asks(run)));
      const off = zone.off?.findLast(([from]) => ago <= from)?.[1] ?? 0;
      const { holds = 0 } = zone;
      return [ago, state, {
        ...said,
        hvac_action: working(row) && !asks ? 'idle' : said.hvac_action,
        current_temperature: Number(said.current_temperature) + holds + off,
        target_temp_low: Number(said.target_temp_low) + holds,
        target_temp_high: Number(said.target_temp_high) + holds,
      }];
    });
    return [`climate.${zone.id}`, { ...rest, attributes: { ...attributes, friendly_name: zone.name }, past: lived }] as const;
  });
  const { house } = home.config;
  return {
    ...home,
    config: { ...home.config, house: {
      ...house, ...more,
      systems: [{ ...house.systems[0]!, zones: zones.map(({ id, name }) => ({ entity: `climate.${id}`, name })) }],
    } },
    entities: { ...Object.fromEntries(thermostats), ...others },
  };
}

/**
 * A second system in the same house, with equipment of its own. It stands at the moment the first one does. What it
 * does then is up to the weather, so its house is made a little leakier until that is what was asked for.
 */
export function withAnother(home: Scenario, zone: { id: string; name: string }, options: HouseOptions & { doing: 'heating' | 'cooling' | 'idle' }): Scenario {
  const { doing, freeHeat = 6, ...open } = options;
  for (let more = 0; more < 6; more += 0.2) {
    const second = inventHouse({ ...open, clock: home.clock, freeHeat: freeHeat + more });
    if (second.entities[CLIMATE]!.past.at(-1)![2]?.hvac_action !== doing) continue;
    // Its entities get names of their own, wherever they are mentioned.
    const own = <T>(value: T): T => JSON.parse(JSON.stringify(value)
      .replaceAll(CLIMATE, `climate.${zone.id}`).replaceAll('"Downstairs"', JSON.stringify(zone.name))
      .replaceAll('sensor.furnace_', `sensor.${zone.id}_furnace_`).replaceAll('"equipment"', `"${zone.id}_equipment"`)) as T;
    const { 'sun.sun': _, 'weather.home': __, ...entities } = second.entities;
    const { house } = home.config;
    return {
      ...home,
      devices: { ...home.devices, ...own(second.devices!) },
      config: { ...home.config, house: { ...house, systems: [...house.systems, ...own(second.config.house.systems)] } },
      entities: { ...home.entities, ...own(entities) },
    };
  }
  throw new Error(`${zone.name} is never ${doing}`);
}

/** No furnace at all: two units on the walls, and a heater that is off. What each does is told by its own thermostat. */
export function withoutDucts(home: Scenario): Scenario {
  const { [CLIMATE]: _, ...others } = home.entities;
  const unit = (name: string, modes: string[], target: number, past: [ago: number, action: string, temperature: number][]): ScenarioEntity => ({
    attributes: { friendly_name: name, hvac_modes: modes, temperature: target, supported_features: 1 },
    past: past.map(([ago, action, temperature]): Row => [ago, 'heat', { hvac_action: action, current_temperature: temperature }]),
  });
  const { house } = home.config;
  return {
    ...home,
    config: { ...home.config, house: { ...house, systems: [
      { kind: 'wall_unit', parts: [{ type: 'heat_pump', speeds: 'many' }, { type: 'filter' }], zones: [{ entity: 'climate.living_room', name: 'Living room' }, { entity: 'climate.bedroom', name: 'Bedroom' }] },
      { kind: 'space_heater', zones: [{ entity: 'climate.workshop', name: 'Workshop' }] },
    ] } },
    entities: {
      ...others,
      'climate.living_room': unit('Living room', ['off', 'heat', 'cool'], 70, [[168, 'heating', 68], [130, 'idle', 70], [100, 'heating', 69], [60, 'idle', 70], [24, 'heating', 69], [16, 'idle', 70], [9, 'heating', 68], [6.5, 'idle', 70], [2.2, 'heating', 68]]),
      'climate.bedroom': unit('Bedroom', ['off', 'heat', 'cool'], 66, [[168, 'idle', 66], [30, 'heating', 65], [26, 'idle', 67], [8, 'heating', 65], [7, 'idle', 66]]),
      'climate.workshop': unit('Workshop', ['off', 'heat'], 60, [[168, 'idle', 61], [11, 'heating', 57], [10, 'idle', 60]]),
    },
  };
}

/** A heater in one room, of which only its own thermostat is known. The room may be one the furnace heats too. */
export function withSpaceHeater(home: Scenario, zone?: string): Scenario {
  const heater: SystemConfig = { kind: 'space_heater', ...(zone && { zone }), zones: [{ entity: 'climate.study_heater', name: 'Study heater' }] };
  const { house } = home.config;
  const row = (ago: number, action: string, temperature: number): Row => [ago, 'heat', { hvac_action: action, current_temperature: temperature }];
  return {
    ...home,
    config: { ...home.config, house: { ...house, systems: [...house.systems, heater] } },
    entities: {
      ...home.entities,
      'climate.study_heater': {
        attributes: { friendly_name: 'Study heater', hvac_modes: ['off', 'heat'], temperature: 72, supported_features: 1 },
        past: [row(24, 'idle', 71), row(10.2, 'heating', 69), row(9.1, 'idle', 72), row(5.6, 'heating', 70), row(4.8, 'idle', 72), row(0.5, 'heating', 70)],
      },
    },
  };
}
