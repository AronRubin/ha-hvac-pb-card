import { describe, expect, it } from 'vitest';
import { scenarios } from '../../demo/scenarios/index.ts';
import { StandInHome } from '../../demo/stand-in/StandInHome.ts';
import { HomeSearch } from '../../src/home-assistant/HomeSearch.ts';
import { parseConfig } from '../../src/HvacCardConfig.ts';

const homeOf = (id: string) => new StandInHome(scenarios.find((s) => s.id === id)!.play(), { day: new Date(2026, 0, 10) });
const busy = homeOf('busy-home');
const search = new HomeSearch(busy);
const entities = (found: { entity: string }[]) => found.map(({ entity }) => entity);

describe('HomeSearch', () => {
  it('puts likely thermostats first and leaves out the car', () => {
    expect(entities(search.thermostats)).toEqual(['climate.downstairs', 'climate.upstairs', 'climate.office', 'climate.space_heater']);
  });

  it('puts a controller that holds no temperature itself after the rooms it controls', () => {
    const zone = { state: 'heat', attributes: { hvac_modes: ['off', 'heat'], supported_features: 401 }, last_changed: '', last_updated: '' };
    const states = {
      'climate.a_controller': { ...zone, entity_id: 'climate.a_controller', attributes: { ...zone.attributes, supported_features: 400 } },
      'climate.bedroom': { ...zone, entity_id: 'climate.bedroom' },
    };
    expect(entities(new HomeSearch(Object.assign(Object.create(busy) as StandInHome, { states })).thermostats)).toEqual(['climate.bedroom', 'climate.a_controller']);
  });

  it('leaves out a car it does not know by the satellite position of its device', () => {
    const { states, entities: registry } = busy;
    const hass = Object.assign(Object.create(busy) as StandInHome, {
      states: { ...states, 'device_tracker.car': { entity_id: 'device_tracker.car', state: 'home', attributes: { source_type: 'gps' }, last_changed: '', last_updated: '' } },
      entities: { ...registry, 'climate.office': { ...registry['climate.office'], device_id: 'other' }, 'device_tracker.car': { entity_id: 'device_tracker.car', device_id: 'other' } },
    });
    expect(entities(new HomeSearch(hass).thermostats)).not.toContain('climate.office');
  });

  it('switches on what is certain, with the settings the card itself accepts', () => {
    const house = search.house();
    expect(() => parseConfig({ house })).not.toThrow();
    expect(house).toEqual({
      version: 1,
      weather: 'weather.home',
      outdoor_air: [{ entity: expect.stringMatching(/index$/), scale: 'us_aqi' }],
      systems: [{
        zones: [{ entity: 'climate.downstairs' }, { entity: 'climate.upstairs' }],
        parts: [
          { type: 'burner', speeds: 'many', effort: 'sensor.furnace_output' },
          { type: 'air_conditioner' },
          { type: 'fan', airflow: 'sensor.furnace_airflow' },
          { type: 'filter', remaining: 'sensor.furnace_filter' },
          { type: 'humidifier', entity: 'binary_sensor.humidifier', remaining: 'sensor.humidifier_life' },
          { type: 'uv_lamp', remaining: 'sensor.uv_lamp_life' },
        ],
        faults: [{ entity: 'binary_sensor.furnace_lockout', name: 'Indoor unit locked out' }],
      }],
    });
  });

  it('starts with an empty house when there is no thermostat, instead of an invented one', () => {
    const states = Object.fromEntries(Object.entries(busy.states).filter(([id]) => !id.startsWith('climate.')));
    expect(new HomeSearch(Object.assign(Object.create(busy) as StandInHome, { states })).house().systems).toEqual([]);
  });

  it('never offers an index that runs the other way as one it can judge', () => {
    expect(entities(search.outdoorAir)).not.toContain('sensor.universal_index');
    expect(search.scaleOf('sensor.universal_index')).toBeUndefined();
    expect(search.scaleOf('sensor.local_index')).toBe('us_aqi');
  });

  it('offers what else is measured outdoors, but switches on only the index', () => {
    const smoke = new HomeSearch(homeOf('smoke'));
    expect(entities(smoke.outdoorAir)).toEqual(expect.arrayContaining(['sensor.outdoor_index', 'sensor.outdoor_pm2_5', 'sensor.outdoor_pm10']));
    expect(smoke.house().outdoor_air).toEqual([{ entity: 'sensor.outdoor_index', scale: 'us_aqi' }]);
    expect([smoke.isPollutant('sensor.outdoor_pm10'), smoke.isPollutant('sensor.outdoor_index')]).toEqual([true, false]);
  });

  it('offers areas as rooms without fridges, gardens or the thermostat itself', () => {
    const rooms = search.rooms(['climate.downstairs']).map(({ room }) => room);
    expect(rooms.map(({ name }) => name).sort()).toEqual(['Bedroom', 'Living room', 'Office', 'Study']);
    expect(rooms.find(({ name }) => name === 'Office')).toEqual({ name: 'Office', temperature: ['sensor.office_temperature'], humidity: ['sensor.office_humidity'] });
  });

  it('prefers the sensor the owner chose for an area', () => {
    const areas = { ...busy.areas, bath: { ...busy.areas.bath!, temperature_entity_id: 'sensor.shower' } };
    const rooms = new HomeSearch(Object.assign(Object.create(busy) as StandInHome, { areas })).rooms([]);
    expect(rooms.find(({ room }) => room.name === 'Bathroom')?.room.temperature).toEqual(['sensor.shower']);
  });

  it('says that an outdoor sensor sits on the equipment', () => {
    expect(search.outdoorTemperatures(['climate.downstairs'])).toMatchObject([{ entity: 'sensor.furnace_outdoor', onEquipment: true }]);
  });

  it('suggests windows and doors, but no car door', () => {
    expect(entities(search.openings).sort()).toEqual(['binary_sensor.bedroom_window', 'binary_sensor.garage_door']);
  });

  it('finds little in a bare home, and does not fail without a registry', () => {
    const bare = homeOf('only-a-thermostat');
    const plain = Object.assign(Object.create(bare) as StandInHome, { entities: undefined, devices: undefined, areas: undefined });
    expect(new HomeSearch(plain).house()).toEqual({ version: 1, weather: 'weather.home', systems: [{ zones: [{ entity: 'climate.hallway' }] }] });
  });
});
