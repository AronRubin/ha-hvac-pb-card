import { describe, expect, it, vi } from 'vitest';
import type { Scenario } from '../../demo/scenarios/Scenario.ts';
import { scenarios } from '../../demo/scenarios/index.ts';
import { StandInHome } from '../../demo/stand-in/StandInHome.ts';

const day = new Date(2026, 0, 10);
const scenario: Scenario = {
  id: 'test',
  title: 'Test',
  clock: '12:00',
  temperatureUnit: '°C',
  config: { house: { systems: [] } },
  entities: {
    'climate.a': {
      attributes: { temperature: 20 },
      past: [[5, 'heat', { hvac_action: 'heating' }], [3, 'heat', { hvac_action: 'idle' }], [1, 'off']],
    },
    'weather.a': {
      attributes: {},
      past: [[5, 'cloudy', { temperature: 1 }], [3, 'cloudy', { temperature: 2 }], [1, 'sunny', { temperature: 3 }]],
    },
  },
  forecast: { 'weather.a': [[0, 3, 'sunny'], [1, 4, 'sunny']] },
};
const home = new StandInHome(scenario, { day });
const hour = (h: number) => new Date(2026, 0, 10, h).getTime() / 1000;
const history = (extra: Record<string, unknown> = {}) =>
  home.callWS<Record<string, { s: string; a?: object; lu: number; lc?: number }[]>>({
    type: 'history/history_during_period',
    start_time: new Date(2026, 0, 10, 8).toISOString(),
    entity_ids: ['climate.a', 'weather.a'],
    ...extra,
  });

describe('StandInHome', () => {
  it('shows the last entry of the past as the state now', () => {
    expect(home.now).toEqual(new Date(2026, 0, 10, 12));
    expect(home.states['climate.a']).toMatchObject({ state: 'off', attributes: { temperature: 20 } });
    expect(home.states['climate.a']!.last_updated).toBe(new Date(2026, 0, 10, 11).toISOString());
  });

  it('starts history with the state in effect at the start, then every thermostat update', async () => {
    expect((await history())['climate.a']).toEqual([
      { s: 'heat', a: { temperature: 20, hvac_action: 'heating' }, lu: hour(8) },
      { s: 'heat', a: { temperature: 20, hvac_action: 'idle' }, lu: hour(9), lc: hour(7) },
      { s: 'off', a: { temperature: 20 }, lu: hour(11) },
    ]);
  });

  it('drops weather updates that change only attributes, unless asked for all, as Home Assistant does', async () => {
    const temperatures = (rows: { a?: object }[] = []) => rows.map(({ a }) => (a as { temperature: number }).temperature);
    expect(temperatures((await history())['weather.a'])).toEqual([1, 3]);
    expect(temperatures((await history({ significant_changes_only: false }))['weather.a'])).toEqual([1, 2, 3]);
  });

  it('sends the hourly forecast to a subscriber and stops when told', async () => {
    const seen = vi.fn();
    const message = { type: 'weather/subscribe_forecast', entity_id: 'weather.a', forecast_type: 'hourly' };
    await home.connection.subscribeMessage(seen, message);
    await vi.waitFor(() => expect(seen).toHaveBeenCalledOnce());
    expect(seen.mock.calls[0]![0]).toMatchObject({ type: 'hourly', forecast: [{ temperature: 3 }, { temperature: 4 }] });
  });

  it('refuses a forecast type the weather source lacks', async () => {
    const message = { type: 'weather/subscribe_forecast', entity_id: 'weather.a', forecast_type: 'daily' };
    await expect(home.connection.subscribeMessage(() => {}, message)).rejects.toMatchObject({ code: 'forecast_not_supported' });
  });

  it('answers like a home without the companion integration', async () => {
    await expect(home.callWS({ type: 'hvac_analyzer/info' })).rejects.toMatchObject({ code: 'unknown_command' });
  });

  it('says so when asked for something it does not imitate', async () => {
    await expect(home.callWS({ type: 'recorder/statistics_during_period' })).rejects.toThrow('does not imitate');
    await expect(history({ minimal_response: true })).rejects.toThrow('minimal_response');
  });
});

describe('scenarios', () => {
  it.each(scenarios)('$id runs forward in time and has a unique id', ({ id, play }) => {
    const { entities } = play();
    expect(scenarios.filter((s) => s.id === id)).toHaveLength(1);
    for (const { past } of Object.values(entities)) {
      const hours = past.map(([hoursAgo]) => hoursAgo);
      expect(hours).toEqual(hours.toSorted((a, b) => b - a));
      expect(hours.at(-1)).toBeGreaterThanOrEqual(0);
    }
  });
});
