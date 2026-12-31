import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import { LIMITS, type Level, type OutdoorReading } from '../analysis/AirLevels.ts';
import { DUE } from '../analysis/PartStatus.ts';
import { valueOf } from '../model/Reading.ts';
import { SPAN } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import { icon, type IconName } from './icons.ts';
import { renderFact, type Row } from './Row.ts';
import { hasPast, renderTrend, type TrendOptions } from './Trend.ts';

const LEVELS: Level[] = ['good', 'fair', 'poor'];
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
  static hasSomething({ air, house }: Story): boolean {
    return air.sensed || air.alsoOutdoors.length > 0 || house.systems.some(({ parts }) => parts.has('filter')) || house.openings.length + house.exhaustFans.length > 0;
  }

  get warning(): boolean {
    return this.#story.air.urgent;
  }

  /** Only what a sensor says. Without one, what the filter does, which is not a verdict on the air. */
  get title(): string {
    const { air, filterPasses } = this.#story;
    if (air.particles) return `${capital(air.particles.level)} air`;
    if (air.co2) return `${capital(STALE[air.co2.level])} air`;
    if (filterPasses !== undefined) return `Air filtered ${this.#about}${Math.round(filterPasses)}×`;
    if (air.outdoors) return `${capital(air.outdoors.level)} air outside`;
    return this.#story.filterLeft === undefined ? 'No air sensor' : 'Filter';
  }

  /** What is helping or harming, the most pressing first. */
  get note(): string {
    const { air, filterPasses } = this.#story;
    const { open } = air.openings;
    if (open.length) return open.length > 1 ? `${open.length} windows open` : `${open[0]} open`;
    if (air.exhaust.running.length) return 'Exhaust fan on';
    if (air.particles && air.co2 && air.co2.level !== 'good') return `But ${STALE[air.co2.level]}`;
    const left = this.#story.filterLeft;
    const filter = left === undefined ? '' : left <= DUE ? 'filter due' : `filter ${Math.round(left * 100)}% left`;
    const counted = !air.particles && !air.co2 && filterPasses !== undefined;
    return capital([counted && 'in 24 hours', filter].filter(Boolean).join(', '));
  }

  /** How each filter stands. Several are told apart by the system they are in. */
  #filters(): TemplateResult[] {
    const { filterPasses, house: { systems } } = this.#story;
    const passes = filterPasses !== undefined && `${this.#about}${Math.round(filterPasses)}× in 24 h`;
    const several = systems.length > 1;
    const each = systems.flatMap(({ name, lives }) => {
      const left = valueOf(lives.get('filter') ?? { mark: 'unknown' });
      return left === undefined ? [] : [{ name: several ? `Filter, ${name}` : 'Filter', says: left <= DUE ? 'due for a change' : `${Math.round(left * 100)}% left` }];
    });
    if (passes && (several || !each.length)) return [...each.map(({ name, says }) => renderFact('filter', name, says)), renderFact('filter', several ? 'All air filtered' : 'Filter', passes)];
    return each.map(({ name, says }) => renderFact('filter', name, [says, passes].filter(Boolean).join(' · ')));
  }

  /** The count is only as good as the house's volume. */
  get #about(): string {
    return this.#story.house.volume.assumed ? 'about ' : '';
  }

  /** Fine particles indoors. Without a sensor for them the air outside, which says so. */
  get trend(): TrendOptions | undefined {
    const { air, house, now, formats } = this.#story;
    const { particles, outdoors } = air;
    const within = (high: number) => [{ from: now - SPAN, to: now, low: 0, high }];
    const inside = house.rooms.find(({ name }) => name === particles?.room);
    const number = (value: number) => String(Math.round(value));
    const [good] = LIMITS.particles;
    if (inside)
      return {
        now, formats, series: inside.particlesPast, least: 14, name: number, band: within(good),
        edge: `good to ${good} µg`, description: 'Fine particles over the last 12 hours, in µg/m³',
      };
    if (!outdoors) return undefined;
    const index = outdoors.scale === 'us_aqi';
    const high = index ? LIMITS.us_aqi[0] : good;
    return {
      now, formats, series: outdoors.past, least: index ? 75 : 14, name: number, band: within(high),
      edge: `outside, good to ${high}${index ? '' : ' µg'}`, description: `${index ? 'Air quality index' : 'Fine particles'} outside over the last 12 hours`,
    };
  }

  /** Indoors and outdoors on one scale. */
  #levels(width: number): SVGTemplateResult | typeof nothing {
    const { particles, outdoors } = this.#story.air;
    if (!particles && !outdoors) return nothing;
    const each = (width - 4) / 3;
    const middle = (level: Level) => 2 + (LEVELS.indexOf(level) + 0.5) * each - 1.5;
    const beside = particles && outdoors && particles.level === outdoors.level ? 10 : 0;
    const mark = (level: Level, name: IconName, shift: number) => svg`<g transform="translate(${middle(level) - 8.5 + shift} -1)">${icon(name, 17)}</g>`;
    return svg`<svg class="levels" width=${width} height="40" viewBox="0 0 ${width} 40" aria-hidden="true">
      ${LEVELS.map((level, n) => svg`<rect class="level ${level} ${particles?.level === level || outdoors?.level === level ? 'here' : ''}" x=${2 + n * each} y="17" width=${each - 3} height="6" rx="3" />
        <text class="quiet" x=${middle(level)} y="36" font-size="12" text-anchor="middle">${level}</text>`)}
      ${particles ? mark(particles.level, 'home', -beside) : nothing}${outdoors ? mark(outdoors.level, 'cloud', beside) : nothing}</svg>`;
  }

  detail = (width: number): TemplateResult => {
    const { air } = this.#story;
    const { trend } = this;
    const { openings, exhaust, particles, co2, outdoors, alsoOutdoors } = air;
    const inRoom = (room: string | undefined) => (this.#story.house.rooms.length > 1 && room ? `, ${room}` : '');
    return html`
      ${trend && hasPast(trend)
        ? html`<small>${particles ? `Fine particles, ${particles.room}` : `${outdoors!.scale === 'us_aqi' ? 'Air quality index' : 'Fine particles'} outside`}, last 12 hours</small>
          ${renderTrend(trend, width)}`
        : nothing}
      ${this.#levels(Math.min(width, 260))}
      ${particles
        ? renderFact('home', `Fine particles${inRoom(particles.room)}`, `${Math.round(particles.value)} µg/m³ · ${particles.level}`, particles.level === 'poor')
        : renderFact('home', 'Indoor air', 'no particle sensor')}
      ${co2 ? renderFact('fresh', `CO₂${inRoom(co2.room)}`, `${this.#story.formats.number(co2.value)} ppm · ${STALE[co2.level]}`) : nothing}
      ${[...(outdoors ? [outdoors] : []), ...alsoOutdoors].map(renderOutdoors)}
      ${this.#filters()}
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
      filterPasses !== undefined && this.#story.house.volume.assumed && 'They assume a house of typical size, because none is set.',
    ];
    return sources.filter(Boolean).join(' ');
  }
}

/** Without a unit it is an index, and one on an unknown scale may run backwards. */
const renderOutdoors = ({ scale, now, level, name, says, unit }: OutdoorReading): TemplateResult => {
  const amount = Math.round(now);
  if (scale === 'us_aqi') return renderFact('cloud', 'Outside air', `AQI ${amount} · ${level}`, level === 'poor');
  if (scale === 'pm25') return renderFact('cloud', 'Fine particles outside', `${amount} µg/m³ · ${level}`, level === 'poor');
  return renderFact('cloud', name, unit ? says : `${amount}, scale not set`);
};

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
