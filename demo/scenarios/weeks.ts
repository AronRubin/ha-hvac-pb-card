import type { Held, HouseOptions } from './InventedHouse.ts';

// The weather, the schedules and the habits of the invented homes. Never copy any of them from a real home.

const home: Held = { low: 69, high: 77, preset: 'home' };
const night: Held = { low: 65, high: 75, preset: 'sleep' };
export const day: HouseOptions['schedule'] = [['05:45', home], ['23:00', night]];
export const steady: HouseOptions['schedule'] = [['00:00', home]];

export const winterWeek = (now: number, tonight = now): HouseOptions['outside'] => [
  [-180, 44], [-140, 31], [-110, 38], [-80, 27], [-50, 41], [-26, 35], [-6, now], [4, now], [12, tonight], [30, tonight],
];
export const summerWeek = (now: number): HouseOptions['outside'] => [[-180, 74], [-140, 82], [-100, 77], [-60, 86], [-30, 79], [0, now], [36, now - 3]];
const humidifier: [number, number][] = [[10.6, 9.9], [7.1, 6.5], [3.3, 2.8]];
const dryDay: [number, number][] = [[-12, 35], [-10, 38], [-7, 35], [-6.4, 37], [-3.2, 35], [-2.7, 38], [0, 36]];

export const winter = { sun: ['07:20', '16:50'] as [string, string], condition: 'cloudy', swing: 6, schedule: day, humidifier, humidity: dryDay };
export const evenRooms = { living: 69, bedroom: 68, study: 70 };
