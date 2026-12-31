import { scenarios } from '../../demo/scenarios/index.ts';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { StandInHome } from '../../demo/stand-in/StandInHome.ts';
import { HOUR } from '../../src/analysis/Runs.ts';
import { Story } from '../../src/analysis/Story.ts';
import { WeekLine } from '../../src/analysis/WeekLine.ts';
import { Formats } from '../../src/Formats.ts';
import { HomeReader } from '../../src/home-assistant/HomeReader.ts';
import { PastStates } from '../../src/home-assistant/PastStates.ts';
import type { ForecastHour } from '../../src/model/House.ts';
import { Series } from '../../src/model/Series.ts';

export const MINUTE = 60_000;
export const formats = new Formats({ language: 'en', hour12: true });

/** A series from minutes and values. */
export const series = <T>(...points: [minute: number, value: T | undefined][]): Series<T> =>
  new Series(points.map(([minute, value]) => ({ at: minute * MINUTE, value })));

/** One scenario, read the way the card reads a home. */
export async function tell(id: string, change: (scenario: Scenario) => Scenario = (s) => s) {
  const scenario = change(scenarios.find((s) => s.id === id)!.play());
  const home = new StandInHome(scenario, { day: new Date(2026, 0, 10) });
  const config = { type: 'custom:hvac-card', ...scenario.config };
  const now = home.now.getTime();
  const past = new PastStates();
  const { attributes, states, airOnly } = HomeReader.entities(config.house);
  past.replace(
    await PastStates.fetch(home, [
      { entities: attributes, from: now - 168 * HOUR, attributes: true },
      { entities: states, from: now - 168 * HOUR, attributes: false },
      { entities: airOnly, from: now - 24 * HOUR, attributes: true },
    ]),
  );
  const reader = new HomeReader(home, past);
  let forecast: ForecastHour[] = [];
  await reader.followForecast(config.house.weather!, (hours) => (forecast = hours));
  await Promise.resolve();
  const house = reader.house(config.house);
  const lines = house.systems.map((system) => new WeekLine(system, house.weather.temperatures, now));
  const again = (shown?: string) => new Story(house, forecast, now, formats, { lines, shown });
  return { home, house, line: lines[0]!, now, story: again(), again };
}
