import { partsOf, type PartStatus } from '../analysis/PartStatus.ts';
import { stageOf, type Stage } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import type { SystemStory } from '../analysis/SystemStory.ts';
import type { Level } from '../analysis/AirLevels.ts';
import { HEADLINE } from '../FirstRead.ts';
import type { PartKind, UnitKind, WeatherReadings } from '../model/House.ts';
import { airflowUnit, UNKNOWN, valueOf } from '../model/Reading.ts';
import type { Floor, RoomKind } from '../model/RoomKind.ts';
import { gapTo, type Activity, type ZoneReadings } from '../model/ZoneReadings.ts';

/** The weather outdoors, taken apart so that a theme can draw each piece. */
export interface Weather {
  cover: 'clear' | 'partly' | 'overcast' | 'storm' | 'fog' | 'unknown';
  falling?: 'rain' | 'heavy rain' | 'snow' | 'sleet';
  lightning?: true;
  windy?: true;
}

const WEATHER: Record<string, Weather | undefined> = {
  sunny: { cover: 'clear' },
  'clear-night': { cover: 'clear' },
  partlycloudy: { cover: 'partly' },
  cloudy: { cover: 'overcast' },
  fog: { cover: 'fog' },
  windy: { cover: 'clear', windy: true },
  'windy-variant': { cover: 'partly', windy: true },
  rainy: { cover: 'overcast', falling: 'rain' },
  pouring: { cover: 'storm', falling: 'heavy rain' },
  snowy: { cover: 'overcast', falling: 'snow' },
  'snowy-rainy': { cover: 'overcast', falling: 'sleet' },
  hail: { cover: 'storm', falling: 'sleet' },
  lightning: { cover: 'storm', lightning: true },
  'lightning-rainy': { cover: 'storm', falling: 'rain', lightning: true },
};

/** Air from the equipment, in the colour and amount a theme draws it with. */
export interface Air {
  mode?: 'heat' | 'cool';
  stage?: Stage;
  /** Share of the fan's maximum, or a middling one when it only says that it runs. */
  share: number;
}

/** Equipment that stands in a room, with what someone who looks closer wants to know. */
export interface UnitFacts {
  /** The thermostat's. */
  id: string;
  name: string;
  kind: UnitKind;
  /** The zone whose room it is in: its own, or another's where it is a guest. */
  zone: string;
  /** What it blows or radiates. Left out while it rests, and when nobody knows. */
  air?: Air;
  /** Nobody knows whether it runs. */
  silent: boolean;
  fault: boolean;
  /** What it does, its parts, how warm the room is and what it holds. */
  rows: readonly Omit<PartStatus, 'kind'>[];
}

/** One zone, for a picture that shows several. */
export interface ZoneFacts {
  id: string;
  name: string;
  short?: string;
  indoors?: string;
  /** How far it is off when that is worth showing. */
  gap?: { text: string; degrees: number; cold: boolean };
  /** What comes out of its vents. Left out when nothing does, or nobody knows. */
  air?: Air;
  /** Whether the equipment in the picture serves it. */
  served: boolean;
  floor?: Floor;
  kind: RoomKind;
  window: 'none' | 'closed' | 'open';
}

export type Daylight = 'night' | 'dawn' | 'day' | 'dusk';

/** The sun this many degrees above or below the horizon still colours the sky. */
const TWILIGHT = 6;

/** Walls lose heat in proportion to the difference across them; this many °F apart draws the widest bands. */
const FULL_LOSS = 80;
/** Closer than this, in °F, nothing worth drawing crosses the walls. */
const NO_LOSS = 4;
/** Below and above these, in °F, it looks cold or hot outdoors. */
const COLD = 36;
const HOT = 85;

/**
 * What every theme's flow picture shows, whatever it looks like. A theme decides how to draw these facts
 * and never works out more, so no theme can know something another does not.
 */
export class FlowFacts {
  /** Whether there is equipment with ducts. Without it the house has only units in its rooms. */
  readonly central: boolean;
  /** Equipment that stands in the rooms. */
  readonly units: readonly UnitFacts[];
  /** The parts of the equipment with ducts. A picture shows only these. */
  readonly parts: ReadonlySet<PartKind>;
  /** What each part is doing or has left, for a closer look. */
  readonly statuses: readonly PartStatus[];
  /** Whether a humidifier is adding water. */
  readonly humidifying: boolean;
  /** Which source is at work. Undefined while resting, and while nothing is known. */
  readonly mode?: 'heat' | 'cool';
  /** Whether each heater is at work, and how hard. `on` is missing while the system heats and nothing says which one does. */
  readonly heaters: ReadonlyMap<PartKind, { on?: boolean; stage?: Stage }>;
  /** What the unit outdoors does, if there is one. A heat pump takes heat in there while it heats. */
  readonly outdoorUnit?: 'cooling' | 'heating' | 'defrosting' | 'resting' | 'unknown';
  /** True when the thermostat says nothing, so the picture must not look at rest. */
  readonly silent: boolean;
  /** Whether air goes round. Undefined when unknown. */
  readonly moving?: boolean;
  /** Share of the fan's maximum. Undefined when only "moving" is known. */
  readonly flow?: number;
  readonly flowText?: string;
  readonly stage?: Stage;
  /** Heat the source delivers, as a share of its maximum. */
  readonly delivered?: number;
  /** Heat crossing the walls, as a share of the widest band. Above 0 it leaves, below 0 it comes in. Estimated. */
  readonly throughWalls: number;
  readonly indoors?: string;
  /** The gap in words when it is worth showing, and its direction. */
  readonly gap?: { text: string; cold: boolean };
  readonly outdoors?: string;
  /** How it looks outdoors. Mild when the temperature is not known. */
  readonly feels: 'cold' | 'mild' | 'hot';
  readonly weather: Weather;
  readonly daylight: Daylight;
  /** Whether the sun stands above the horizon. The sky is still light for a while after it has set. */
  readonly sunUp: boolean;
  /** Outdoor air on a scale the card knows. */
  readonly outdoorAir?: { text: string; level: Level };
  readonly openings: 'none' | 'closed' | 'open';
  /** Every zone with rooms of its own, when there are several. A heater in another zone's room adds none. */
  readonly zones: readonly ZoneFacts[];
  /** Something is open, and nothing says in which zone. */
  readonly openSomewhere: boolean;
  /** The part or opening a finding is about. */
  readonly marked?: { about: PartKind | 'opening'; kind: 'fault' | 'warning' };
  /** The whole picture in words. */
  readonly description: string;

  constructor(story: Story) {
    const { house, formats, shown } = story;
    const { system } = shown;
    this.central = !system.inRoom;
    // What a unit in a room does is said of that unit. The middle of the house then stands empty.
    const activity = this.central ? shown.activity : 'off';
    this.parts = this.central ? system.parts : new Set();
    this.statuses = this.central ? story.parts : [];
    this.humidifying = this.central && system.humidifiers.some(({ running }) => valueOf(running));
    this.silent = system.activity.mark === 'unknown';
    if (activity === 'heating' || activity === 'cooling') this.mode = activity === 'heating' ? 'heat' : 'cool';

    const heats = activity === 'heating' || activity === 'defrosting';
    this.heaters = new Map(system.heaters.map(({ kind, running, effort }) => {
      const on = heats ? valueOf(running) : false;
      const share = on ? valueOf(effort) : undefined;
      return [kind, { ...(on !== undefined && { on }), ...(share !== undefined && { stage: stageOf(share) }) }];
    }));
    const pump = this.heaters.get('heat_pump');
    if (this.parts.has('heat_pump') || this.parts.has('air_conditioner'))
      this.outdoorUnit = this.mode === 'cool' ? 'cooling' : !pump ? 'resting'
        : activity === 'defrosting' ? 'defrosting' : pump.on ? 'heating' : pump.on === undefined ? 'unknown' : 'resting';

    const { flow, moving } = this.central ? movementOf(shown) : { moving: false };
    if (flow !== undefined) this.flow = flow;
    if (moving !== undefined) this.moving = moving;
    if (moving && flow !== undefined) this.flowText = `${formats.number(valueOf(system.airflow)!)} ${airflowUnit(system.airflow)}`.trim();

    if (this.mode) {
      const effort = valueOf(system.effort[this.mode]);
      if (effort !== undefined) this.stage = stageOf(effort);
      this.delivered = effort ?? 0.6;
    }

    const outdoors = valueOf(house.weather.here ?? UNKNOWN) ?? valueOf(house.weather.temperature);
    const guests = new Set(story.systems.flatMap(({ system: { inRoom, zones } }) => (inRoom?.zone ? zones : [])));
    const placed = story.zones.filter((zone) => !guests.has(zone));
    const temperatures = placed.flatMap(({ temperature }) => valueOf(temperature) ?? []);
    const indoors = temperatures.length ? temperatures.reduce((sum, one) => sum + one, 0) / temperatures.length : undefined;
    const celsius = house.temperatureUnit === '°C';
    const degree = celsius ? 1.8 : 1;
    if (indoors !== undefined) this.indoors = formats.degrees(indoors);
    if (outdoors !== undefined) this.outdoors = formats.degrees(outdoors);
    const fahrenheit = outdoors === undefined ? undefined : outdoors * degree + (celsius ? 32 : 0);
    this.feels = fahrenheit === undefined || (fahrenheit > COLD && fahrenheit < HOT) ? 'mild' : fahrenheit <= COLD ? 'cold' : 'hot';
    const difference = indoors === undefined || outdoors === undefined ? 0 : (indoors - outdoors) * degree;
    this.throughWalls = Math.abs(difference) < NO_LOSS ? 0 : Math.max(-1, Math.min(1, difference / FULL_LOSS));
    const gapOf = ({ temperature: read, target: held }: ZoneReadings) => {
      const [temperature, target] = [valueOf(read), valueOf(held)];
      const gap = temperature === undefined || !target ? 0 : gapTo(target, temperature);
      return Math.abs(gap) * degree < 1.5 ? undefined : { degrees: gap, cold: gap < 0, from: formats.degrees(gap < 0 ? target!.low : target!.high) };
    };
    const single = placed.length === 1 ? gapOf(placed[0]!) : undefined;
    if (single) this.gap = { text: `${formats.gap(single.degrees)} from ${single.from}`, cold: single.cold };

    this.weather = WEATHER[house.weather.condition ?? ''] ?? { cover: 'unknown' };
    this.daylight = daylightAt(house.weather.sun, formats.minutesOfDay(story.now));
    this.sunUp = house.weather.sun ? house.weather.sun.elevation > 0 : this.daylight !== 'night';
    const { outdoors: air } = story.air;
    if (air) this.outdoorAir = { text: `${air.scale === 'pm25' ? 'PM2.5' : 'AQI'} ${Math.round(air.now)}`, level: air.level };
    this.openings = story.air.openings.open.length ? 'open' : house.openings.length ? 'closed' : 'none';
    const windows = house.openings.map((opening) => ({ open: valueOf(opening.open), zone: story.zoneOf(opening) }));
    this.openSomewhere = windows.some(({ open, zone }) => open && !zone);
    this.zones = placed.length < 2 ? [] : story.systems.flatMap((one) => one.system.zones.filter((zone) => placed.includes(zone)).map((zone): ZoneFacts => {
      const [temperature, gap, air] = [valueOf(zone.temperature), gapOf(zone), airInto(zone, one)];
      const own = windows.filter((window) => window.zone === zone);
      return {
        id: zone.id, name: zone.name, served: this.central && one === shown, kind: zone.kind ?? 'other', ...(zone.short && { short: zone.short }),
        window: own.some(({ open }) => open) ? 'open' : own.length ? 'closed' : 'none',
        ...(zone.floor && { floor: zone.floor }), ...(air && { air }),
        ...(temperature !== undefined && { indoors: formats.degrees(temperature) }),
        ...(gap && { gap: { text: formats.gap(gap.degrees), degrees: gap.degrees, cold: gap.cold } }),
      };
    }));
    this.units = story.systems.flatMap((one) => (one.system.inRoom ? unitsOf(one, story) : []));
    const about = story.findings.find((finding) => finding.about && (finding.system ?? system.id) === system.id);
    if (about) this.marked = { about: about.about!, kind: about.kind === 'fault' ? 'fault' : 'warning' };
    this.description = this.#describe(story.firstRead.headline, this.central && story.systems.filter((one) => !one.system.inRoom).length > 1 ? system.name : undefined, story);
  }

  #describe(headline: string, equipment: string | undefined, { zones }: Story): string {
    const roomOf = ({ id, zone }: UnitFacts) => (zone === id ? '' : ` in ${zones.find((one) => one.id === zone)!.name}`);
    const walls = this.throughWalls > 0 ? 'Heat is leaving through the walls and roof' : this.throughWalls < 0 && 'Heat is coming in from outdoors';
    return [
      headline,
      ...this.zones.map(({ name, indoors, gap, air }) =>
        `${name} ${indoors ?? 'not reporting'}${gap ? `, ${gap.text}` : ''}${air ? `, ${air.mode === 'heat' ? 'warm air' : air.mode === 'cool' ? 'cool air' : 'air'} coming in` : ''}`),
      !this.zones.length && this.indoors && `${this.indoors} indoors${this.gap ? `, ${this.gap.text}` : ''}`,
      ...this.units.map((unit) => `${WHAT[unit.kind]}${roomOf(unit)}: ${unit.name}, ${unit.rows[0]!.says.toLowerCase()}`),
      this.outdoors && `${this.outdoors} outdoors`,
      this.flowText ? `Air goes round at ${this.flowText}` : this.moving && 'Air is going round',
      walls,
      this.openings === 'open' && 'A window is open',
      equipment && `The equipment shown serves ${equipment}`,
    ].filter(Boolean).join('. ') + '.';
  }
}

/** Whether a system moves air, and what share of its most. Undefined where nothing says. */
function movementOf({ system: { airflow: read, maxAirflow }, activity }: SystemStory): { flow?: number; moving?: boolean } {
  const airflow = valueOf(read);
  if (airflow !== undefined && maxAirflow) {
    const flow = Math.min(1, airflow / maxAirflow);
    return { flow, moving: flow > 0.05 };
  }
  return activity === undefined ? {} : { moving: activity === 'heating' || activity === 'cooling' || activity === 'fan' };
}

const SOURCES: ReadonlySet<PartKind> = new Set(['burner', 'electric_heater', 'heat_pump', 'air_conditioner']);
const WHAT: Record<UnitKind, string> = { space_heater: 'Heater in the room', wall_unit: 'Unit on the wall' };

/** One for each zone, because several heads can share what stands outdoors. */
function unitsOf(story: SystemStory, { findings, formats }: Story): UnitFacts[] {
  const { system, activity: together } = story;
  const fault = findings.some(({ kind, system: about }) => kind === 'fault' && about === system.id);
  const parts = partsOf(system, together, findings, formats);
  return system.zones.map((zone): UnitFacts => {
    const activity = system.zones.length > 1 ? valueOf(zone.activity) : together;
    const [air, temperature, target] = [airInto(zone, story), valueOf(zone.temperature), valueOf(zone.target)];
    const state = fault ? 'fault' : activity === undefined ? 'unknown' : air ? 'working' : 'resting';
    return {
      id: zone.id, name: zone.name, kind: system.inRoom!.kind, zone: system.inRoom!.zone ?? zone.id, silent: activity === undefined, fault, ...(air && { air }),
      rows: [
        { name: zone.name, says: activity === undefined ? 'Not reporting' : HEADLINE[activity], state },
        // It may work for another head while this one rests.
        ...parts.map((part) => (system.zones.length > 1 && SOURCES.has(part.kind) ? { ...part, name: `Shared ${part.name.toLowerCase()}` } : part)),
        ...(temperature === undefined ? [] : [{ name: 'Measures', says: formats.degrees(temperature), state: 'resting' as const }]),
        ...(target ? [{ name: 'Holds', says: formats.range(target.low, target.high), state: 'resting' as const }] : []),
      ],
    };
  });
}

const calls = (activity: Activity | undefined) => (activity === 'defrosting' ? 'heating' : activity);

/** Dampers let the air into the zones that call. With no zone calling the fan runs on, and then they all get some. */
function airInto(zone: ZoneReadings, story: SystemStory): Air | undefined {
  const { system: { zones, effort: efforts }, activity } = story;
  const { flow = 0.5, moving } = movementOf(story);
  const calling = (one: ZoneReadings) => activity !== undefined && calls(valueOf(one.activity)) === calls(activity);
  if (!moving || !(calling(zone) || !zones.some(calling))) return undefined;
  const mode = activity === 'heating' ? 'heat' : activity === 'cooling' ? 'cool' : undefined;
  const effort = mode && valueOf(efforts[mode]);
  return { share: flow, ...(mode && { mode }), ...(effort !== undefined && { stage: stageOf(effort) }) };
}

/** From the sun itself where Home Assistant follows it, because five o'clock is dark in one season and bright in another. */
function daylightAt(sun: WeatherReadings['sun'], minutesOfDay: number): Daylight {
  if (sun) return sun.elevation < -TWILIGHT ? 'night' : sun.elevation > TWILIGHT ? 'day' : sun.rising ? 'dawn' : 'dusk';
  const hour = minutesOfDay / 60;
  return hour < 6 || hour >= 20 ? 'night' : hour < 8.5 ? 'dawn' : hour < 17 ? 'day' : 'dusk';
}
