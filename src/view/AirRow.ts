import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import type { Level } from '../analysis/AirLevels.ts';
import { DUE } from '../analysis/PartStatus.ts';
import { SPAN } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import { valueOf } from '../model/Reading.ts';
import { icon, type IconName } from './icons.ts';
import { renderFact, type Row } from './Row.ts';
import { renderTrend } from './Trend.ts';

const LEVELS: Level[] = ['good', 'fair', 'poor'];
/** Up to this many µg/m³ of fine particles is good. */
const GOOD_PARTICLES = 9;
const STALE = { good: 'fresh', fair: 'stale', poor: 'very stale' } as const;

/** How clean the air is indoors and outdoors on one scale, with what is helping or harming it. */
export class AirRow implements Row {
  readonly icon = 'air';
  readonly name = 'Air quality';
  readonly tint = 'air';
  readonly #story: Story;

  constructor(story: Story) {
    this.#story = story;
  }

  /** Whether there is anything at all to show. */
  static hasSomething({ air, house, system }: Story): boolean {
    return air.sensed || air.outdoorsUnjudged !== undefined || system.parts.has('filter') || house.openings.length + house.exhaustFans.length > 0;
  }

  get warning(): boolean {
    return this.#story.air.urgent;
  }

  /** Only what a sensor says. Without one, what the filter does, which is not a verdict on the air. */
  get title(): string {
    const { air, filterPasses } = this.#story;
    if (air.particles) return `${capital(air.particles.level)} air`;
    if (air.co2) return `${capital(STALE[air.co2.level])} air`;
    if (filterPasses !== undefined) return `Air filtered ${Math.round(filterPasses)}×`;
    if (air.outdoors) return `${capital(air.outdoors.level)} air outside`;
    return this.#left === undefined ? 'No air sensor' : 'Filter';
  }

  /** What is helping or harming, the most pressing first. */
  get note(): string {
    const { air, filterPasses } = this.#story;
    const { open } = air.openings;
    if (open.length) return open.length > 1 ? `${open.length} windows open` : `${open[0]} open`;
    if (air.exhaust.running.length) return 'Exhaust fan on';
    if (air.particles && air.co2 && air.co2.level !== 'good') return `But ${STALE[air.co2.level]}`;
    const left = this.#left;
    const filter = left === undefined ? '' : left <= DUE ? 'filter due' : `filter ${Math.round(left * 100)}% left`;
    const counted = !air.particles && !air.co2 && filterPasses !== undefined;
    return capital([counted && 'in 24 hours', filter].filter(Boolean).join(', '));
  }

  get #left(): number | undefined {
    return valueOf(this.#story.system.lives.get('filter') ?? { mark: 'unknown' });
  }

  scale = (width: number): SVGTemplateResult | typeof nothing => {
    const { particles, outdoors } = this.#story.air;
    if (!particles && !outdoors) return nothing;
    const each = (width - 4) / 3;
    const middle = (level: Level) => 2 + (LEVELS.indexOf(level) + 0.5) * each - 1.5;
    const beside = particles && outdoors && particles.level === outdoors.level ? 10 : 0;
    const mark = (level: Level, name: IconName, shift: number) => svg`<g transform="translate(${middle(level) - 8.5 + shift} -1)">${icon(name, 17)}</g>`;
    return svg`<svg class="scale" width=${width} height="40" viewBox="0 0 ${width} 40" aria-hidden="true">
      ${LEVELS.map((level, n) => svg`<rect class="level ${level} ${particles?.level === level || outdoors?.level === level ? 'here' : ''}" x=${2 + n * each} y="17" width=${each - 3} height="6" rx="3" />
        <text class="quiet" x=${middle(level)} y="36" font-size="12" text-anchor="middle">${level}</text>`)}
      ${particles ? mark(particles.level, 'home', -beside) : nothing}${outdoors ? mark(outdoors.level, 'cloud', beside) : nothing}</svg>`;
  };

  detail = (width: number): TemplateResult => {
    const { air, house, filterPasses, now, formats } = this.#story;
    const left = this.#left;
    const { openings, exhaust, particles, co2, outdoors } = air;
    const past = particles && house.rooms.find(({ name }) => name === particles.room)?.particlesPast;
    const inRoom = (room: string | undefined) => (this.#story.house.rooms.length > 1 && room ? `, ${room}` : '');
    const filter = [
      left !== undefined && (left <= DUE ? 'due for a change' : `${Math.round(left * 100)}% left`),
      filterPasses !== undefined && `${Math.round(filterPasses)}× in 24 h`,
    ].filter(Boolean).join(' · ');
    return html`
      ${past
        ? html`<small>Fine particles, ${particles!.room}, last 12 hours</small>
          ${renderTrend({
            now, formats, series: past, least: 14, name: (value) => String(Math.round(value)), description: 'Fine particles over the last 12 hours, in µg/m³',
            band: [{ from: now - SPAN, to: now, low: 0, high: GOOD_PARTICLES }],
          }, width)}`
        : nothing}
      ${particles
        ? renderFact('home', `Fine particles${inRoom(particles.room)}`, `${Math.round(particles.value)} µg/m³ · ${particles.level}`, particles.level === 'poor')
        : renderFact('home', 'Indoor air', 'no particle sensor')}
      ${co2 ? renderFact('fresh', `CO₂${inRoom(co2.room)}`, `${this.#story.formats.number(co2.value)} ppm · ${STALE[co2.level]}`) : nothing}
      ${outdoors
        ? renderFact('cloud', 'Outside air', outdoors.scale === 'pm25' ? `${Math.round(outdoors.value)} µg/m³ · ${outdoors.level}` : `AQI ${Math.round(outdoors.value)} · ${outdoors.level}`, outdoors.level === 'poor')
        : air.outdoorsUnjudged === undefined ? nothing : renderFact('cloud', 'Outside air', `${Math.round(air.outdoorsUnjudged)}, scale not set`)}
      ${filter ? renderFact('filter', 'Filter', filter) : nothing}
      ${openings.listed
        ? renderFact(openings.open.length ? 'window-open' : 'window', 'Windows',
            openings.open.length ? `${openings.open.join(', ')} open${openings.onPurpose ? ', on purpose' : ''}` : openings.known ? 'closed' : 'not all reporting', air.urgent && openings.open.length > 0)
        : nothing}
      ${exhaust.listed ? renderFact('fan', 'Exhaust fans', exhaust.running.length ? `${exhaust.running.join(', ')} on` : exhaust.known ? 'off' : 'not all reporting') : nothing}
      <p class="note">${this.#note()}</p>`;
  };

  #note(): string {
    const { air, filterPasses } = this.#story;
    const sources = [
      air.particles || air.outdoors ? 'Levels follow the US EPA scale for outdoor air.' : 'Without a particle sensor the card can’t say how clean the air is.',
      air.co2 && 'CO₂ tells how much fresh air there is, not how clean it is.',
      filterPasses !== undefined && 'Filter passes count the same indoor air going round, not fresh air.',
    ];
    return sources.filter(Boolean).join(' ');
  }
}

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
