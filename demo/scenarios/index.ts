import { inventHouse, type Held, type HouseOptions } from './InventedHouse.ts';
import { around } from './rooms.ts';
import type { Scenario } from './Scenario.ts';
import { crowd } from './crowd.ts';
import { electricFurnace, heatPump } from './otherHeaters.ts';
import { ecobee, honeywell, twoStage } from './otherThermostats.ts';

/** A scenario in the list. Its week is only played when someone asks for it, because that takes a moment. */
export interface ListedScenario {
  id: string;
  title: string;
  play: () => Scenario;
}

const invented = (options: HouseOptions): ListedScenario => ({ id: options.id, title: options.title, play: () => inventHouse(options) });

// Everything here is invented. Never copy a reading, a schedule or a size from a real home into this file.

const home: Held = { low: 69, high: 77, preset: 'home' };
const night: Held = { low: 65, high: 75, preset: 'sleep' };
const day: HouseOptions['schedule'] = [['05:45', home], ['23:00', night]];
const steady: HouseOptions['schedule'] = [['00:00', home]];

const winterWeek = (now: number, tonight = now): HouseOptions['outside'] => [
  [-180, 44], [-140, 31], [-110, 38], [-80, 27], [-50, 41], [-26, 35], [-6, now], [4, now], [12, tonight], [30, tonight],
];
const summerWeek = (now: number): HouseOptions['outside'] => [[-180, 74], [-140, 82], [-100, 77], [-60, 86], [-30, 79], [0, now], [36, now - 3]];
const humidifier: [number, number][] = [[10.6, 9.9], [7.1, 6.5], [3.3, 2.8]];
const dryDay: [number, number][] = [[-12, 35], [-10, 38], [-7, 35], [-6.4, 37], [-3.2, 35], [-2.7, 38], [0, 36]];

const winter = { sun: ['07:20', '16:50'] as [string, string], condition: 'cloudy', swing: 6, schedule: day, humidifier, humidity: dryDay };
const evenRooms = { living: 69, bedroom: 68, study: 70 };

/** The home a new user has: one thermostat and nothing else, in degrees Celsius. */
const bare: Scenario = {
  id: 'only-a-thermostat',
  title: 'Only a thermostat, in °C',
  clock: '08:10',
  temperatureUnit: '°C',
  config: { house: { version: 1, weather: 'weather.home', systems: [{ zones: [{ entity: 'climate.hallway' }] }] } },
  entities: {
    'climate.hallway': {
      attributes: { friendly_name: 'Hallway', hvac_modes: ['off', 'heat'], temperature: 20, supported_features: 1 },
      past: [
        [20, 'heat', { hvac_action: 'idle', current_temperature: 20.4 }],
        [9.4, 'heat', { hvac_action: 'heating', current_temperature: 19.6 }],
        [8.7, 'heat', { hvac_action: 'idle', current_temperature: 20.4 }],
        [5.2, 'heat', { hvac_action: 'heating', current_temperature: 19.5 }],
        [4.4, 'heat', { hvac_action: 'idle', current_temperature: 20.5 }],
        [0.4, 'heat', { hvac_action: 'heating', current_temperature: 19.6 }],
      ],
    },
    'weather.home': {
      attributes: { friendly_name: 'Home', temperature_unit: '°C', supported_features: 2 },
      past: [[20, 'rainy', { temperature: 7 }], [6, 'rainy', { temperature: 4 }], [1, 'rainy', { temperature: 5 }]],
    },
  },
  forecast: { 'weather.home': Array.from({ length: 24 }, (_, n) => [n, Math.round(5 + 4 * Math.sin(n / 4)), 'rainy']) },
};

export const scenarios: ListedScenario[] = [
  invented({ ...winter, id: 'heating-evening', title: 'Heating on a cold evening', clock: '19:30', outside: winterWeek(33), doing: 'heating', wear: { humidifier: 35, uv_lamp: 64 }, ...around(evenRooms) }),
  invented({ ...winter, id: 'resting', title: 'Resting on a mild afternoon', clock: '14:20', outside: winterWeek(47, 41), condition: 'partlycloudy', doing: 'idle', ...around({ living: 71, bedroom: 69, study: 72 }) }),
  invented({ ...winter, id: 'warming-up', title: 'Warming up in the morning', clock: '06:40', outside: winterWeek(30), doing: 'heating', filterLeft: 8, wear: { humidifier: 72, uv_lamp: 5, electrostatic_cell: 'silent' }, ...around({ living: 67, bedroom: 66, study: 67, bathFan: [[0.4, 0]] }) }),
  invented({
    id: 'cooling', title: 'Cooling, one room too warm', clock: '16:10', condition: 'sunny', swing: 11, schedule: steady,
    outside: summerWeek(83), doing: 'cooling', humidity: [[-12, 59], [-6, 57], [0, 53]],
    ...around({ living: 77, bedroom: 81, study: 78, aqi: 63 }),
  }),
  invented({ ...winter, id: 'cold-night', title: 'A cold night coming', clock: '20:45', outside: winterWeek(30, 3), schedule: steady, doing: 'heating', ...around({ ...evenRooms, particles: [[24, 5], [1.2, 14], [0.5, 9]] }) }),
  invented({
    ...winter, id: 'flat-out', title: 'Flat out in extreme cold', clock: '06:30', condition: 'snowy', schedule: steady,
    outside: [[-180, 38], [-120, 24], [-70, 31], [-30, 16], [-10, -22], [2, -27], [12, -8], [30, 6]],
    doing: 'heating', humidity: [[-12, 26], [0, 21]], humidifier: [[14, 0]], ...around({ living: 67, bedroom: 66, study: 64 }),
  }),
  invented({ ...winter, id: 'lockout', title: 'Furnace locked out', clock: '08:15', outside: winterWeek(29), faultSince: 2.6, ...around({ living: 62, bedroom: 61, study: 60 }) }),
  invented({ ...winter, id: 'silent', title: 'Thermostat not reporting', clock: '15:50', outside: winterWeek(38), silentSince: 0.7, ...around(evenRooms) }),
  invented({ ...winter, id: 'offline', title: 'Online service down', clock: '18:25', outside: winterWeek(36), offlineSince: 0.4, humidifier: [[14, 0.5]], wear: { humidifier: 72, uv_lamp: 60 } }),
  invented({ ...winter, id: 'window-open', title: 'Heating with a window open', clock: '17:20', outside: winterWeek(35), doing: 'heating', ...around({ ...evenRooms, bedroom: 65, window: [[0.8, 0]] }) }),
  invented({
    id: 'smoke', title: 'Smoke outside, a window open', clock: '17:00', condition: 'fog', swing: 9, schedule: steady,
    outside: [[-180, 72], [0, 70], [36, 69]], fanSince: 3.2, humidity: [[-12, 44], [0, 46]],
    ...around({ living: 75, bedroom: 75, study: 76, aqi: 172, outdoorParticles: [86, 112], particles: [[24, 6], [1.6, 21], [1.1, 38], [0.5, 47]], window: [[1.7, 0]] }),
  }),
  invented({ ...winter, id: 'no-air-sensors', title: 'No air sensors', clock: '19:30', outside: winterWeek(33), doing: 'heating', filterLeft: 85 }),
  { id: 'busy-home', title: 'A busy home, to set up', play: () => crowd(inventHouse({ ...winter, id: 'busy-home', title: 'A busy home, to set up', clock: '19:30', outside: winterWeek(33), doing: 'heating', wear: { humidifier: 35, uv_lamp: 64 }, ...around(evenRooms) })) },
  { id: 'two-stage', title: 'A two-stage air conditioner', play: () => twoStage(inventHouse({ id: 'two-stage', title: 'A two-stage air conditioner', clock: '16:10', condition: 'sunny', swing: 11, schedule: steady, outside: summerWeek(83), doing: 'cooling', ...around({ living: 77, bedroom: 77, study: 78 }) })) },
  { id: 'heat-pump', title: 'A heat pump with backup heat', play: () => heatPump(ecobee(inventHouse({ ...winter, id: 'heat-pump', title: 'A heat pump with backup heat', clock: '06:40', outside: winterWeek(24), doing: 'heating' }))) },
  { id: 'electric-furnace', title: 'An electric furnace', play: () => electricFurnace(inventHouse({ ...winter, id: 'electric-furnace', title: 'An electric furnace', clock: '19:30', outside: winterWeek(33), doing: 'heating' })) },
  { id: 'ecobee', title: 'An ecobee with room sensors', play: () => ecobee(inventHouse({ ...winter, id: 'ecobee', title: 'An ecobee with room sensors', clock: '06:40', outside: winterWeek(30), doing: 'heating' })) },
  { id: 'honeywell', title: 'A Honeywell thermostat', play: () => honeywell(inventHouse({ ...winter, id: 'honeywell', title: 'A Honeywell thermostat', clock: '19:30', outside: winterWeek(33), doing: 'heating' })) },
  { id: bare.id, title: bare.title, play: () => bare },
];
