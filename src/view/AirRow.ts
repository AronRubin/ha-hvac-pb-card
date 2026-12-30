import { html, nothing, svg, type TemplateResult } from 'lit';
import type { Level } from '../analysis/AirLevels.ts';
import type { Story } from '../analysis/Story.ts';
import { valueOf } from '../model/Reading.ts';
import { icon, type IconName } from './icons.ts';
import { renderFact, type Row } from './Row.ts';

const LEVELS: Level[] = ['good', 'fair', 'poor'];
/** A filter with this share of its life left is due. Most makers only count days, so it is never called dirty. */
const FILTER_DUE = 0.1;

/** How clean the air is indoors and outdoors on one scale, with what is helping or harming it. */
export class AirRow implements Row {
  readonly icon = 'air';
  readonly name = 'Air quality';
  readonly #story: Story;

  constructor(story: Story) {
    this.#story = story;
  }

  /** Whether there is anything at all to show. */
  static hasSomething({ air, house, system }: Story): boolean {
    return air.sensed || air.outdoorsUnjudged !== undefined || system.parts.has('filter') || house.openings.length + house.exhaustFans.length > 0;
  }

  get emphasis() {
    return this.#story.air.urgent ? ('warning' as const) : undefined;
  }

  get words(): string | TemplateResult {
    const { air, filterPasses } = this.#story;
    const left = valueOf(this.#story.system.filterLeft);
    const factors: [IconName, string, boolean][] = [];
    if (left !== undefined && left <= FILTER_DUE) factors.push(['filter', 'Due', false]);
    if (air.openings.open.length)
      factors.push(['window-open', air.openings.open.length > 1 ? `${air.openings.open.length} open` : 'Open', air.urgent]);
    if (air.exhaust.running.length) factors.push(['fan', 'Exhaust', false]);
    if (air.co2 && air.co2.level !== 'good') factors.push(['fresh', 'Stale', false]);
    if (factors.length)
      return html`${factors.slice(0, 2).map(
        ([name, text, warn]) => html`<span class="pair ${warn ? 'warning' : ''}">${icon(name, 18)}${text}</span>`,
      )}`;
    if (air.particles) return capital(air.particles.level);
    if (air.co2) return 'Fresh';
    if (filterPasses !== undefined) return `${Math.round(filterPasses)}× filtered`;
    return air.outdoors ? `${capital(air.outdoors.level)} outside` : 'No air sensor';
  }

  get strip(): TemplateResult {
    const { air, system } = this.#story;
    if (!air.particles && !air.outdoors) {
      const left = valueOf(system.filterLeft);
      return html`<span class="pair quiet">${left === undefined ? nothing : html`${icon('filter', 18)}${Math.round(left * 100)}% left`}</span>`;
    }
    const mark = (name: IconName, level: Level, offset: number) =>
      svg`<g transform="translate(${10 + LEVELS.indexOf(level) * 44 + offset} 0)" color=${level === 'poor' ? 'var(--warning)' : 'var(--ink)'}>${icon(name, 17)}</g>`;
    return html`<svg viewBox="0 0 150 27" width="150" height="27" aria-hidden="true">
      ${LEVELS.map((_, n) => svg`<rect x=${10 + n * 44} y="20" width="42" height="6" rx="2" fill=${`var(--level-${n})`} />`)}
      ${air.particles ? mark('home', air.particles.level, 3) : nothing}
      ${air.outdoors ? mark('cloud', air.outdoors.level, 23) : nothing}
    </svg>`;
  }

  detail = (): TemplateResult => {
    const { air, system, filterPasses } = this.#story;
    const left = valueOf(system.filterLeft);
    const { openings, exhaust, particles, co2, outdoors } = air;
    const inRoom = (room: string | undefined) => (this.#story.house.rooms.length > 1 && room ? `, ${room}` : '');
    const filter = [
      left !== undefined && (left <= FILTER_DUE ? 'due for a change' : `${Math.round(left * 100)}% left`),
      filterPasses !== undefined && `${Math.round(filterPasses)}× in 24 h`,
    ].filter(Boolean).join(' · ');
    return html`
      ${particles
        ? renderFact('home', `Fine particles${inRoom(particles.room)}`, `${Math.round(particles.value)} µg/m³ · ${particles.level}`, particles.level === 'poor')
        : renderFact('home', 'Indoor air', 'no particle sensor')}
      ${co2 ? renderFact('fresh', `CO₂${inRoom(co2.room)}`, `${this.#story.formats.number(co2.value)} ppm · ${{ good: 'fresh', fair: 'stale', poor: 'very stale' }[co2.level]}`) : nothing}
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

const capital = (word: string): string => word[0]!.toUpperCase() + word.slice(1);
