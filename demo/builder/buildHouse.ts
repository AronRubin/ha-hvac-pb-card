import type { HouseDescription, PartConfig, SystemConfig } from '../../src/HvacCardConfig.ts';
import { inventHouse, switched, type HouseOptions } from '../scenarios/InventedHouse.ts';
import { around } from '../scenarios/rooms.ts';
import type { Scenario, ScenarioEntity } from '../scenarios/Scenario.ts';
import { onOneFurnace, withAnother, type InventedZone } from '../scenarios/severalZones.ts';
import { steady, summerWeek, winter, winterWeek } from '../scenarios/weeks.ts';
import { settle, type Blueprint, type Weather, type ZoneCount } from './Blueprint.ts';

type Row = ScenarioEntity['past'][number];
type Doing = 'heating' | 'cooling' | 'idle';
type Conditions = Pick<HouseOptions, 'clock' | 'condition' | 'swing' | 'outside' | 'schedule' | 'humidity' | 'sun' | 'fanSince'> & { doing: Doing };

const { schedule, sun, humidity } = winter;
const CONDITIONS: Record<Weather, Conditions> = {
  cold: { clock: '19:30', condition: 'cloudy', swing: 6, outside: winterWeek(33), schedule, sun, humidity, doing: 'heating' },
  freezing: {
    clock: '06:30', condition: 'snowy', swing: 6, schedule: steady, sun, humidity: [[-12, 29], [0, 25]], doing: 'heating',
    outside: [[-180, 38], [-120, 24], [-70, 31], [-30, 16], [-10, 2], [2, -4], [12, 7], [30, 15]],
  },
  mild: { clock: '14:20', condition: 'partlycloudy', swing: 6, outside: winterWeek(47, 41), schedule, sun, humidity, doing: 'idle' },
  hot: { clock: '16:10', condition: 'sunny', swing: 11, outside: summerWeek(83), schedule: steady, humidity: [[-12, 54], [0, 49]], doing: 'cooling' },
  smoke: { clock: '17:00', condition: 'fog', swing: 9, outside: [[-180, 72], [0, 70], [36, 69]], schedule: steady, humidity: [[-12, 44], [0, 46]], fanSince: 3.2, doing: 'idle' },
};

const WINDOW_SINCE = 1.4;

const at = (past: readonly Row[], ago: number): Row | undefined => past.findLast(([when]) => when >= ago);

/** Every choice becomes something the card has to find out from Home Assistant, as in a real home. */
export function buildHouse(chosen: Blueprint): Scenario {
  const house = settle(chosen);
  const conditions = CONDITIONS[house.weather];
  const { doing, ...weather } = conditions;
  const { humidifier, uvLamp, electrostaticCell, cooling, trouble } = house;
  // With its fan set to stay on a house never rests, and one that is broken or has no cooling can't do what the weather asks.
  const able = weather.fanSince === undefined && !(doing === 'heating' && trouble === 'lockout') && !(doing === 'cooling' && !cooling);
  let home = inventHouse({
    ...weather, id: 'built', title: 'Your house', cooler: cooling,
    ...(able && { doing }),
    ...(humidifier && { humidifier: weather.sun ? winter.humidifier : [] }),
    wear: { ...(humidifier && { humidifier: 35 }), ...(uvLamp && { uv_lamp: 64 }), ...(electrostaticCell && { electrostatic_cell: 'silent' as const }) },
    ...(trouble === 'lockout' && { faultSince: 2.6 }),
    ...(trouble === 'silent' && { silentSince: 0.7 }),
  });

  if (house.heating === 'none') home = withoutCentral(home);
  else {
    if (house.heating !== 'gas') home = heatedBy(home, house.heating);
    if (!cooling) home = withParts(home, (parts) => parts.filter(({ type }) => type !== 'air_conditioner'));
    if (house.zones > 1) home = onOneFurnace(home, zonesOf(house));
    if (house.addition) {
      const { fanSince: _, humidity: __, ...second } = conditions;
      home = withAnother(home, { id: 'addition', name: 'Addition' }, { ...second, id: 'addition', title: 'Addition' });
    }
  }
  home = withUnits(home, house);
  return withSensors(home, house);
}

const withHouse = (home: Scenario, change: (house: HouseDescription) => Partial<HouseDescription>): Scenario =>
  ({ ...home, config: { ...home.config, house: { ...home.config.house, ...change(home.config.house) } } });

const withParts = (home: Scenario, change: (parts: PartConfig[]) => PartConfig[]): Scenario =>
  withHouse(home, ({ systems }) => ({ systems: systems.map((system) => ({ ...system, parts: change(system.parts ?? []) })) }));

/** The same week, heated by something else. What the furnace gave is what the other has to give. */
function heatedBy(home: Scenario, heating: 'electric' | 'heat_pump'): Scenario {
  const { 'sensor.furnace_output': output, ...entities } = home.entities;
  const climate = entities['climate.downstairs']!;
  const reports = (name: string, unit: string | undefined, say: (percent: number, action: unknown) => number): ScenarioEntity => {
    const moments = [...new Set([...output!.past, ...climate.past].map(([ago]) => ago))].sort((a, b) => b - a);
    const past = moments.map((ago): Row => {
      const [, percent] = at(output!.past, ago) ?? output!.past[0]!;
      return [ago, percent === 'unavailable' ? percent : String(say(Number(percent), at(climate.past, ago)?.[2]?.hvac_action))];
    });
    return { origin: { platform: 'ha_carrier', device: 'equipment' }, attributes: { friendly_name: name, state_class: 'measurement', ...(unit && { unit_of_measurement: unit }) }, past: past.filter(([, state], n) => state !== past[n - 1]?.[1]) };
  };
  if (heating === 'electric')
    return withParts({ ...home, entities: { ...entities, 'sensor.electric_heat_stage': reports('Electric heat stage', undefined, (percent) => Math.ceil(percent / 34)) } },
      (parts) => parts.map((part) => (part.type === 'burner' ? { type: 'electric_heater', effort: 'sensor.electric_heat_stage' } : part)));
  // The pump alone up to its limit, and then the strips join in.
  const pumped = withParts({
    ...home,
    entities: {
      ...entities,
      'sensor.heat_pump_output': reports('Heat pump output', '%', (percent, action) => (action === 'cooling' ? 75 : Math.min(100, Math.round(percent * 1.35)))),
      'sensor.backup_heat_stage': reports('Backup heat stage', undefined, (percent) => (percent > 90 ? 1 : 0)),
    },
  }, (parts) => [
    { type: 'heat_pump', effort: 'sensor.heat_pump_output' },
    { type: 'electric_heater', effort: 'sensor.backup_heat_stage', speeds: 'one' },
    ...parts.filter(({ type }) => type !== 'burner' && type !== 'air_conditioner'),
  ]);
  return JSON.parse(JSON.stringify(pumped).replaceAll('sensor.furnace_', 'sensor.air_handler_').replaceAll('"Furnace', '"Air handler')) as Scenario;
}

function zonesOf({ zones, weather, trouble }: Blueprint): InventedZone[] {
  const summer = weather === 'hot';
  // An open window lets the weather into the bedrooms.
  const open: InventedZone['off'] = trouble === 'window' && weather !== 'smoke' && weather !== 'mild' ? [[24, 0], [WINDOW_SINCE, summer ? 2 : -3]] : [[24, 0]];
  const living: InventedZone = { id: 'living_room', name: 'Living room', asks: (run) => run % 3 > 0 };
  const bedrooms: InventedZone = { id: 'bedrooms', name: 'Bedrooms', holds: -1, off: open, asks: (run) => run % 2 === 0 };
  const kitchen: InventedZone = { id: 'kitchen', name: 'Kitchen', off: [[24, summer ? 0 : 1]], asks: (run) => run % 4 === 0 };
  const study: InventedZone = { id: 'study', name: 'Study', asks: (run) => run % 5 === 1 };
  const lists: Record<ZoneCount, InventedZone[]> = {
    1: [],
    2: [{ id: 'downstairs', name: 'Downstairs', asks: (run) => run % 3 > 0 }, { id: 'upstairs', name: 'Upstairs', off: open, asks: (run) => run % 2 === 0 }],
    3: [living, kitchen, bedrooms],
    4: [living, kitchen, bedrooms, study],
    6: [living, kitchen, bedrooms, study, { id: 'guest_room', name: 'Guest room over the garage', holds: summer ? 2 : -4, asks: () => false }, { id: 'basement', name: 'Basement', holds: summer ? 0 : -3, off: [[24, summer ? -4 : 2]], asks: () => false }],
  };
  return lists[zones];
}

function withoutCentral(home: Scenario): Scenario {
  const kept = Object.entries(home.entities).filter(([id]) => id === 'sun.sun' || id === 'weather.home');
  return withHouse({ ...home, entities: Object.fromEntries(kept), devices: {} }, () => ({ systems: [] }));
}

/** A thermostat with nothing behind it that reports, as units in a room mostly are. */
function roomUnit(name: string, target: number, doing: Doing, cools: boolean, offset = 0): ScenarioEntity {
  const mode = doing === 'cooling' ? 'cool' : 'heat';
  const [away, near] = doing === 'cooling' ? [2, 0] : [-2, 0];
  const row = (ago: number, on: boolean): Row => [ago, mode, { hvac_action: on ? doing : 'idle', current_temperature: target + (on ? away : near) + offset }];
  const runs = [168, 130, 100, 60, 24, 16, 9, 6.5, 2.2].map((ago, n) => row(ago, n % 2 === 0));
  return {
    attributes: { friendly_name: name, hvac_modes: ['off', 'heat', ...(cools ? ['cool'] : [])], temperature: target, supported_features: 1 },
    past: doing === 'idle' ? [row(168, false)] : runs,
  };
}

/** Which of the zones a heater in the study stands in. With one zone, or none, it has a room of its own. */
const HEATERS_ZONE: Partial<Record<ZoneCount, string>> = { 2: 'climate.upstairs', 3: 'climate.bedrooms', 4: 'climate.study', 6: 'climate.study' };

function withUnits(home: Scenario, { heating, zones, spaceHeater, wallUnit, weather, trouble }: Blueprint): Scenario {
  const { doing } = CONDITIONS[weather];
  const target = doing === 'cooling' ? 76 : 70;
  const wall = (systems: [id: string, name: string][]): SystemConfig =>
    ({ kind: 'wall_unit', parts: [{ type: 'heat_pump', speeds: 'many' }, { type: 'filter' }], zones: systems.map(([id, name]) => ({ entity: `climate.${id}`, name })) });
  const entities: Scenario['entities'] = {};
  const added: SystemConfig[] = [];
  if (wallUnit && heating === 'none') {
    added.push(wall([['living_room', 'Living room'], ['bedroom', 'Bedroom']]));
    entities['climate.living_room'] = roomUnit('Living room', target, doing, true);
    entities['climate.bedroom'] = roomUnit('Bedroom', target - 2, trouble === 'window' ? doing : 'idle', true);
    if (trouble === 'silent') entities['climate.living_room'].past.push([0.7, 'unavailable']);
  } else if (wallUnit) {
    added.push(wall([['workshop', 'Workshop']]));
    entities['climate.workshop'] = roomUnit('Workshop', target - 4, doing, true);
  }
  if (spaceHeater) {
    const zone = heating === 'none' ? undefined : HEATERS_ZONE[zones];
    const name = zone ? 'Space heater' : 'Study';
    const id = zone ? 'climate.space_heater' : 'climate.study_heater';
    added.push({ kind: 'space_heater', ...(zone && { zone }), zones: [{ entity: id, name }] });
    entities[id] = roomUnit(name, 72, doing === 'heating' ? 'heating' : 'idle', false, doing === 'cooling' ? 5 : 0);
    if (trouble === 'silent' && heating === 'none' && !wallUnit) entities[id].past.push([0.7, 'unavailable']);
  }
  return withHouse({ ...home, entities: { ...home.entities, ...entities } }, ({ systems }) => ({ systems: [...systems, ...added] }));
}

/** Room sensors where there is one zone to put them in. With several, each thermostat knows its own rooms already. */
function withSensors(home: Scenario, { sensors, trouble, weather }: Blueprint): Scenario {
  const thermostats = home.config.house.systems.flatMap(({ zones }) => zones.map(({ entity }) => entity));
  const bedroom = ['climate.bedroom', 'climate.bedrooms', 'climate.upstairs'].find((id) => thermostats.includes(id));
  const opening = { entity: 'binary_sensor.bedroom_window', name: 'Bedroom window', ...(bedroom && { zone: bedroom }) };
  const window: [number, number][] = trouble === 'window' ? [[WINDOW_SINCE, 0]] : [];
  if (!sensors)
    return trouble !== 'window' ? home : withHouse(
      { ...home, entities: { ...home.entities, [opening.entity]: switched(opening.name, window, { device_class: 'window' }) } }, () => ({ openings: [opening] }));
  const smoky = weather === 'smoke';
  const now = Number(home.entities['climate.downstairs']?.past.at(-1)?.[2]?.current_temperature ?? 70);
  const { others, config, areas } = around({
    living: now, bedroom: now + (weather === 'hot' ? 2 : -1), study: now + 1, window,
    aqi: smoky ? 172 : weather === 'hot' ? 63 : 28,
    ...(smoky && { outdoorParticles: [86, 112], particles: trouble === 'window' ? [[24, 6], [1.3, 21], [0.8, 38], [0.3, 47]] : [[24, 6], [1.3, 8], [0.3, 7]] }),
  });
  const single = thermostats.length === 1 && thermostats[0] === 'climate.downstairs';
  const rooms = single ? config.rooms! : [];
  const loose = single ? [] : [{ name: 'Living room', particles: 'sensor.living_room_particles', zones: [thermostats.includes('climate.living_room') ? 'climate.living_room' : thermostats[0]!] }];
  const unused = single ? [] : ['sensor.living_room_temperature', 'sensor.bedroom_temperature', 'sensor.study_temperature', 'sensor.bedroom_co2'];
  const entities = Object.fromEntries(Object.entries(others).filter(([id]) => !unused.includes(id)));
  return withHouse({ ...home, areas: { ...home.areas, ...areas }, entities: { ...home.entities, ...entities } },
    () => ({ ...config, rooms: [...rooms, ...loose], openings: [opening] }));
}

