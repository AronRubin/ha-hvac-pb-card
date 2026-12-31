import type { HouseDescription, PartConfig } from '../../src/HvacCardConfig.ts';
import type { Scenario, ScenarioEntity } from './Scenario.ts';

type Past = ScenarioEntity['past'];
type Keyframes = [hours: number, value: number][];

export interface Held {
  low: number;
  high: number;
  preset: string;
}

export interface HouseOptions {
  id: string;
  title: string;
  /** Local time of day at which the scenario stands, give or take the wait for `doing`. */
  clock: string;
  /** Mean outdoor temperature by hours from now. The day's swing comes on top. */
  outside: Keyframes;
  swing: number;
  condition: string;
  /** What the thermostat holds from each time of day on. */
  schedule: [clock: string, held: Held][];
  /** What the system should be doing at the moment the scenario stands at. */
  doing?: 'heating' | 'cooling' | 'idle';
  humidity?: Keyframes;
  /** How many °F the sun and the people in it keep the house above the weather. More than usual makes it need cooling sooner. */
  freeHeat?: number;
  /** False for a house that nothing can cool. */
  cooler?: boolean;
  /** Hours ago that the furnace stopped with a fault. */
  faultSince?: number;
  /** Hours ago that the thermostat went silent. */
  silentSince?: number;
  /** Hours ago that the maker's online service went down, and everything the equipment reports with it. */
  offlineSince?: number;
  /** Hours ago that the fan was set to stay on. */
  fanSince?: number;
  /** Everything else in the home, by entity id, and where the card is told to find it. */
  others?: Record<string, ScenarioEntity>;
  config?: Partial<Omit<HouseDescription, 'systems'>>;
  areas?: Record<string, string>;
  humidifier?: [from: number, to: number][];
  filterLeft?: number;
  /** Percent of its life each other part has left. A part given without one says nothing about itself. */
  wear?: { humidifier?: number; uv_lamp?: number | 'silent'; electrostatic_cell?: number | 'silent' };
  /** When the sun rises and sets, on the scenario's clock. */
  sun?: [rises: string, sets: string];
}

/** What the thermostat's integration calls its own entities. */
const KEYS: Record<string, string | undefined> = {
  'climate.downstairs': 'thermostat',
  'sensor.furnace_airflow': 'airflow',
  'sensor.furnace_output': 'idu_var',
  'sensor.furnace_filter': 'filter_remaining',
  'binary_sensor.furnace_lockout': 'indoor_unit_lockout',
  'binary_sensor.humidifier': 'humidifier_running',
  'sensor.humidifier_life': 'humidifier_remaining',
  'sensor.uv_lamp_life': 'uv_lamp_remaining',
};

const STEP = 1 / 60;
const DAYS = 7.5;

// The invented house and its equipment. Round numbers, chosen to look plausible and to match no real home.
const HOURS_TO_COOL = 32;
const FREE_HEAT = 6;
const FURNACE_PER_HOUR = 3.6;
const COOLER_PER_HOUR = 1.8;
const FURNACE_STEPS = [0.4, 0.7, 1];
const airflowOf = (effort: number) => Math.round((480 + 700 * effort) / 10) * 10;
const COOLING_AIRFLOW = 1100;
const FAN_AIRFLOW = 500;

const hoursOf = (clock: string): number => {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return hours + minutes / 60;
};

/** The sun's height in an invented place, close enough to tell night, twilight and day apart. */
const elevationAt = (hour: number, [rises, sets]: [string, string]): number => {
  const [up, down] = [hoursOf(rises), hoursOf(sets)];
  return hour >= up && hour <= down
    ? 40 * Math.sin((Math.PI * (hour - up)) / (down - up))
    : -50 * Math.sin((Math.PI * ((hour - down + 24) % 24)) / (24 - down + up));
};

const clockOf = (hours: number): string => {
  const minutes = Math.round((((hours % 24) + 24) % 24) * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

const along = (keyframes: Keyframes, at: number): number => {
  const next = keyframes.findIndex(([hours]) => hours >= at);
  if (next === -1) return keyframes.at(-1)![1];
  if (next === 0) return keyframes[0]![1];
  const [[h0, v0], [h1, v1]] = [keyframes[next - 1]!, keyframes[next]!];
  return v0 + ((v1 - v0) * (at - h0)) / (h1 - h0);
};

/** Something that switches on and off, from its runs in hours ago. */
export const switched = (name: string, runs: [from: number, to: number][], attributes: Record<string, unknown> = {}): ScenarioEntity => ({
  attributes: { friendly_name: name, ...attributes },
  past: [[24, 'off'], ...runs.flatMap(([from, to]): Past => (to > 0 ? [[from, 'on'], [to, 'off']] : [[from, 'on']]))],
});

export const sensor = (name: string, unit: string | undefined, past: [hoursAgo: number, value: number][]): ScenarioEntity => ({
  attributes: { friendly_name: name, state_class: 'measurement', ...(unit && { unit_of_measurement: unit }) },
  past: past.map(([hoursAgo, value]) => [hoursAgo, String(value)]),
});

/**
 * Plays a week in an invented house: a three-stage furnace, a one-stage air conditioner and a thermostat, minute
 * by minute. The card learns what is usual from that week, so the past has to follow the weather as a real one does.
 */
export function inventHouse(options: HouseOptions): Scenario {
  const key = JSON.stringify(options);
  const played = weeks.get(key) ?? play(options);
  weeks.set(key, played);
  return played;
}

/** Weeks already played, because the same one is asked for again whenever something else about the house changes. */
const weeks = new Map<string, Scenario>();

function play(options: HouseOptions): Scenario {
  const clock = hoursOf(options.clock);
  const { freeHeat = FREE_HEAT } = options;
  const outsideAt = (h: number) => along(options.outside, h) + options.swing * Math.cos(((clock + h - 15) / 24) * 2 * Math.PI);
  const schedule = options.schedule.map(([from, held]) => ({ hour: hoursOf(from), from, held }));
  const heldAt = (h: number) => {
    const hour = (((clock + h) % 24) + 24) % 24;
    return (schedule.findLast((change) => change.hour <= hour) ?? schedule.at(-1)!).held;
  };
  const changeAfter = (h: number) => {
    const hour = (((clock + h) % 24) + 24) % 24;
    return (schedule.find((change) => change.hour > hour) ?? schedule[0]!).from;
  };

  interface Minute { at: number; action: string; temperature: number; effort: number; airflow: number }
  const minutes: Minute[] = [];
  let temperature = heldAt(-DAYS * 24).low;
  let action = 'idle';
  let effort = 0;
  let since = 0;
  const end = options.doing ? 3 : 0;
  for (let at = -DAYS * 24; at <= end + STEP / 2; at += STEP) {
    const held = heldAt(at);
    const outside = outsideAt(at);
    const broken = options.faultSince !== undefined && at >= -options.faultSince;
    const ran = action;
    if (action === 'heating' ? temperature > held.low + 0.4 : temperature < held.low - 0.4) action = action === 'heating' ? 'idle' : 'heating';
    else if (action === 'cooling' ? temperature < held.high - 0.4 : temperature > held.high + 0.4) action = action === 'cooling' ? 'idle' : 'cooling';
    if ((broken && action === 'heating') || (options.cooler === false && action === 'cooling')) action = 'idle';
    since = action === ran ? since + STEP : 0;
    if (action === 'heating' && (ran !== 'heating' || Math.round(since * 60) % 15 === 0)) {
      const needed = (held.low - outside - freeHeat) / HOURS_TO_COOL / FURNACE_PER_HOUR + Math.max(0, held.low - temperature - 0.6) * 0.3;
      effort = FURNACE_STEPS.find((step) => step >= needed) ?? 1;
    }
    if (action !== 'heating') effort = 0;
    temperature += STEP * ((outside + freeHeat - temperature) / HOURS_TO_COOL + effort * FURNACE_PER_HOUR - (action === 'cooling' ? COOLER_PER_HOUR : 0));
    const fanOn = options.fanSince !== undefined && at >= -options.fanSince;
    // The fan runs on for two minutes after a call.
    const runOn = action === 'idle' && since < 2 * STEP && minutes.length > 0;
    const airflow = action === 'heating' ? airflowOf(effort) : action === 'cooling' ? COOLING_AIRFLOW : fanOn ? FAN_AIRFLOW : runOn ? minutes.at(-1)!.airflow : 0;
    minutes.push({ at, action: action === 'idle' && fanOn ? 'fan' : action, temperature, effort, airflow });
  }

  // Stand at the moment nearest to the clock at which the house is doing what the scenario is about, and set the
  // clock to it.
  const settled = 12;
  const landing = options.doing
    ? minutes
        .map((minute, n) => ({ minute, n }))
        .filter(({ minute, n }) => minute.at > -3 && minute.action === options.doing && minutes[n - settled]?.action === options.doing)
        .sort((a, b) => Math.abs(a.minute.at) - Math.abs(b.minute.at))[0]
    : { minute: minutes.at(-1)!, n: minutes.length - 1 };
  if (!landing) throw new Error(`${options.id} is never ${options.doing} near ${options.clock}`);
  const shift = landing.minute.at;
  const lived = minutes.slice(0, landing.n + 1).map((minute) => ({ ...minute, ago: Math.max(0, shift - minute.at) }));

  /** Only the moments at which something changed, as Home Assistant records them. */
  const changes = (read: (minute: (typeof lived)[number]) => [string, Record<string, unknown>?]): Past => {
    const past: Past = [];
    let last = '';
    for (const minute of lived) {
      const silent = options.silentSince !== undefined && minute.ago <= options.silentSince;
      const [state, attributes] = silent ? ['unavailable'] : read(minute);
      const key = JSON.stringify([state, attributes]);
      if (key !== last) past.push(attributes ? [minute.ago, state, attributes] : [minute.ago, state]);
      last = key;
    }
    return past;
  };

  const humidity = options.humidity ?? [[0, 38]];
  const hourNow = (clock + shift + 24) % 24;
  const wear = Object.entries(options.wear ?? {}).map(([type, left]) => ({ type, left, id: `sensor.${type}_life` }));
  const remainingOf = (kind: string) => wear.filter(({ type, left }) => type === kind && left !== 'silent').map(({ id }) => ({ remaining: id }))[0];
  const treatment = wear.filter(({ type }) => type !== 'humidifier').map(({ type }) => ({ type, ...remainingOf(type) }) as PartConfig);
  /** What the equipment reports, up to the moment its online service went down. */
  const equipment = (entities: Record<string, ScenarioEntity>): Record<string, ScenarioEntity> => {
    const { offlineSince: since } = options;
    const ours = Object.fromEntries(Object.entries(entities).map(([id, entity]) => [id, { ...entity, origin: { platform: 'ha_carrier', key: KEYS[id] ?? '', device: 'equipment' } }]));
    if (since === undefined) return ours;
    return Object.fromEntries(Object.entries(ours).map(([id, entity]) => [id, { ...entity, past: [...entity.past.filter(([ago]) => ago > since), [since, 'unavailable']] }]));
  };
  const hourly = Array.from({ length: DAYS * 24 }, (_, n) => DAYS * 24 - n - 0.5);
  return {
    id: options.id,
    title: options.title,
    clock: clockOf(clock + shift),
    temperatureUnit: '°F',
    areas: { hall: 'Hall', ...options.areas },
    devices: { equipment: { name: 'Furnace', maker: 'Carrier', area: 'hall' } },
    config: { house: {
      version: 1,
      weather: 'weather.home',
      volume: 15000,
      ...options.config,
      systems: [
        {
          zones: [{ entity: 'climate.downstairs', name: 'Downstairs' }],
          parts: [
            { type: 'burner', effort: 'sensor.furnace_output' },
            { type: 'air_conditioner' },
            { type: 'fan', airflow: 'sensor.furnace_airflow' },
            { type: 'filter', remaining: 'sensor.furnace_filter' },
            ...(options.humidifier ? [{ type: 'humidifier' as const, entity: 'binary_sensor.humidifier', ...remainingOf('humidifier') }] : []),
            ...treatment,
          ],
          faults: [{ entity: 'binary_sensor.furnace_lockout', name: 'Furnace locked out' }],
        },
      ],
    } },
    entities: {
      ...equipment({
        'climate.downstairs': {
          attributes: { friendly_name: 'Downstairs', hvac_modes: ['off', 'heat', 'cool', 'heat_cool'], temperature_unit: '°F', supported_features: 387 },
          past: changes(({ at, ago, action: doing, temperature: t }) => {
            const { low, high, preset } = heldAt(at);
            return [
              'heat_cool',
              {
                hvac_action: doing,
                current_temperature: Math.round(t),
                current_humidity: Math.round(along(humidity, -ago)),
                temperature: null,
                target_temp_low: low,
                target_temp_high: high,
                preset_mode: preset,
                ...(options.schedule.length > 1 && { next_activity_time: changeAfter(at) }),
              },
            ];
          }),
        },
        'sensor.furnace_airflow': {
          attributes: { friendly_name: 'Furnace airflow', unit_of_measurement: 'ft³/min', state_class: 'measurement' },
          past: changes(({ airflow }) => [String(airflow)]),
        },
        'sensor.furnace_output': {
          attributes: { friendly_name: 'Furnace output', unit_of_measurement: '%', state_class: 'measurement' },
          past: changes(({ effort: e }) => [String(Math.round(e * 100))]),
        },
        'sensor.furnace_filter': sensor('Furnace filter left', '%', [[24, options.filterLeft ?? 70]]),
        'binary_sensor.furnace_lockout': switched('Furnace lockout', options.faultSince ? [[options.faultSince, 0]] : [], { device_class: 'problem' }),
        ...(options.humidifier && { 'binary_sensor.humidifier': switched('Humidifier', options.humidifier, { device_class: 'running' }) }),
        ...Object.fromEntries(wear.filter(({ left }) => left !== 'silent').map(({ id, left }) => [id, sensor('Life left', '%', [[24, left as number]])])),
      }),
      'sun.sun': {
        attributes: { friendly_name: 'Sun' },
        past: [[0, 'above_horizon', { elevation: Math.round(elevationAt(hourNow, options.sun ?? ['06:00', '20:00'])), rising: hourNow < 12.5 }]],
      },
      'weather.home': {
        attributes: { friendly_name: 'Home', temperature_unit: '°F', supported_features: 2 },
        past: [...hourly, 0].map((ago) => [ago, options.condition, { temperature: Math.round(outsideAt(shift - ago)) }]),
      },
      ...options.others,
    },
    forecast: {
      'weather.home': Array.from({ length: 36 }, (_, n) => [n, Math.round(outsideAt(shift + n)), options.condition]),
    },
  };
}
