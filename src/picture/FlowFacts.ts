import { stageOf, type Stage } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import type { PartKind } from '../model/House.ts';
import { airflowUnit, valueOf } from '../model/Reading.ts';
import { gapTo } from '../model/ZoneReadings.ts';

export type Sky = 'sun' | 'moon' | 'cloud' | 'rain' | 'snow' | 'haze' | 'wind';

const SKY: Record<string, Sky | undefined> = {
  sunny: 'sun', 'clear-night': 'moon', cloudy: 'cloud', partlycloudy: 'cloud', fog: 'haze', hail: 'snow',
  rainy: 'rain', pouring: 'rain', lightning: 'rain', 'lightning-rainy': 'rain', snowy: 'snow', 'snowy-rainy': 'snow',
  windy: 'wind', 'windy-variant': 'wind',
};

/** Walls lose heat in proportion to the difference across them; this many °F apart draws the widest bands. */
const FULL_LOSS = 80;
/** Closer than this, in °F, nothing worth drawing crosses the walls. */
const NO_LOSS = 4;

/**
 * What every theme's flow picture shows, whatever it looks like. A theme decides how to draw these facts
 * and never works out more, so no theme can know something another does not.
 */
export class FlowFacts {
  /** The parts this system has. A picture shows only these. */
  readonly parts: ReadonlySet<PartKind>;
  /** Which source is at work. Undefined while resting, and while nothing is known. */
  readonly mode?: 'heat' | 'cool';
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
  readonly sky?: Sky;
  readonly openings: 'none' | 'closed' | 'open';
  readonly poorAirOutside: boolean;
  /** The part or opening a finding is about. */
  readonly marked?: { about: PartKind | 'opening'; kind: 'fault' | 'warning' };
  /** The whole picture in words. */
  readonly description: string;

  constructor(story: Story) {
    const { system, house, formats, activity } = story;
    this.parts = system.parts;
    this.silent = system.zones[0]!.activity.mark === 'unknown';
    if (activity === 'heating' || activity === 'cooling') this.mode = activity === 'heating' ? 'heat' : 'cool';

    const airflow = valueOf(system.airflow);
    if (airflow !== undefined && system.maxAirflow) {
      this.flow = Math.min(1, airflow / system.maxAirflow);
      this.moving = this.flow > 0.05;
      if (this.moving) this.flowText = `${formats.number(airflow)} ${airflowUnit(system.airflow)}`.trim();
    } else if (!this.silent) this.moving = this.mode !== undefined || activity === 'fan';

    if (this.mode) {
      const effort = valueOf(system.effort[this.mode]);
      if (effort !== undefined) this.stage = stageOf(effort);
      this.delivered = effort ?? 0.6;
    }

    const zone = system.zones[0]!;
    const [indoors, outdoors, target] = [valueOf(zone.temperature), valueOf(house.weather.temperature), valueOf(zone.target)];
    const degree = house.temperatureUnit === '°C' ? 1.8 : 1;
    if (indoors !== undefined) this.indoors = formats.degrees(indoors);
    if (outdoors !== undefined) this.outdoors = formats.degrees(outdoors);
    const difference = indoors === undefined || outdoors === undefined ? 0 : (indoors - outdoors) * degree;
    this.throughWalls = Math.abs(difference) < NO_LOSS ? 0 : Math.max(-1, Math.min(1, difference / FULL_LOSS));
    if (indoors !== undefined && target) {
      const gap = gapTo(target, indoors);
      if (Math.abs(gap) * degree >= 1.5)
        this.gap = { text: `${formats.gap(gap)} from ${formats.degrees(gap < 0 ? target.low : target.high)}`, cold: gap < 0 };
    }

    const sky = SKY[house.weather.condition ?? ''];
    this.poorAirOutside = story.air.outdoors?.level === 'poor';
    if (this.poorAirOutside) this.sky = 'haze';
    else if (sky) this.sky = sky;
    this.openings = story.air.openings.open.length ? 'open' : house.openings.length ? 'closed' : 'none';
    const about = story.findings.find((finding) => finding.about);
    if (about) this.marked = { about: about.about!, kind: about.kind === 'fault' ? 'fault' : 'warning' };
    this.description = this.#describe(story.firstRead.headline);
  }

  #describe(headline: string): string {
    const walls = this.throughWalls > 0 ? 'Heat is leaving through the walls and roof' : this.throughWalls < 0 && 'Heat is coming in from outdoors';
    return [
      headline,
      this.indoors && `${this.indoors} indoors${this.gap ? `, ${this.gap.text}` : ''}`,
      this.outdoors && `${this.outdoors} outdoors`,
      this.flowText ? `Air goes round at ${this.flowText}` : this.moving && 'Air is going round',
      walls,
      this.openings === 'open' && 'A window is open',
    ].filter(Boolean).join('. ') + '.';
  }
}
