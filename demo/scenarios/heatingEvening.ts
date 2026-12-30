import type { Scenario } from './Scenario.ts';

const run = (from: number, to: number, start: number, end: number): [number, string, Record<string, unknown>][] => [
  [from, 'heat', { hvac_action: 'heating', current_temperature: start }],
  [to, 'heat', { hvac_action: 'idle', current_temperature: end }],
];

/** Invented: a two-stage gas furnace holding 69° on an ordinary cold evening, in the middle of a run. */
export const heatingEvening: Scenario = {
  id: 'heating-evening',
  title: 'Heating on a cold evening',
  clock: '19:30',
  temperatureUnit: '°F',
  entities: {
    'climate.downstairs': {
      attributes: {
        friendly_name: 'Downstairs',
        hvac_modes: ['off', 'heat', 'cool', 'heat_cool'],
        temperature: 69,
        temperature_unit: '°F',
        supported_features: 385,
      },
      past: [
        ...run(12, 11.2, 67, 69),
        ...run(9.5, 9.1, 68, 69),
        ...run(6.8, 6.5, 68, 69),
        ...run(3.9, 3.5, 68, 69),
        ...run(1.8, 1.4, 68, 69),
        [0.2, 'heat', { hvac_action: 'heating', current_temperature: 68 }],
      ],
    },
    'weather.home': {
      attributes: { friendly_name: 'Home', temperature_unit: '°F', supported_features: 2 },
      past: [
        [12, 'cloudy', { temperature: 33, humidity: 78 }],
        [8, 'partlycloudy', { temperature: 39, humidity: 66 }],
        [5, 'partlycloudy', { temperature: 43, humidity: 58 }],
        [2, 'cloudy', { temperature: 40, humidity: 63 }],
        [0.5, 'cloudy', { temperature: 37, humidity: 70 }],
      ],
    },
    'sensor.furnace_airflow': {
      attributes: { friendly_name: 'Furnace airflow', unit_of_measurement: 'ft³/min', state_class: 'measurement' },
      past: [
        [12, '610'], [11.2, '0'], [9.5, '540'], [9.1, '0'], [6.8, '540'], [6.5, '0'],
        [3.9, '540'], [3.5, '0'], [1.8, '540'], [1.4, '0'], [0.2, '560'],
      ],
    },
  },
  forecast: {
    'weather.home': [
      [0, 37, 'cloudy'], [1, 36, 'cloudy'], [2, 35, 'cloudy'], [3, 33, 'partlycloudy'], [4, 32, 'clear-night'],
      [5, 31, 'clear-night'], [6, 30, 'clear-night'], [7, 29, 'clear-night'], [8, 28, 'clear-night'],
      [9, 27, 'clear-night'], [10, 27, 'clear-night'], [11, 28, 'clear-night'], [12, 30, 'sunny'],
    ],
  },
};
