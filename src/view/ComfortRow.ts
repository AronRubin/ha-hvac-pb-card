import { html, nothing, type SVGTemplateResult, type TemplateResult } from 'lit';
import type { RoomComfort } from '../analysis/Comfort.ts';
import type { Story } from '../analysis/Story.ts';
import { renderExtras, type Row } from './Row.ts';
import { renderScale } from './Scale.ts';
import { hasPast, renderTrend, type TrendOptions } from './Trend.ts';

/** Each room as a dot against the band being held. Only the room that stands out is named. */
export class ComfortRow implements Row {
  readonly icon = 'thermometer';
  readonly name = 'Comfort';
  readonly tint = 'comfort';
  readonly warning = false;
  readonly #story: Story;
  /** One °F in the house's own unit. */
  readonly #degree: number;

  constructor(story: Story) {
    this.#story = story;
    this.#degree = story.house.temperatureUnit === '°C' ? 5 / 9 : 1;
  }

  get title(): string {
    const { comfort, formats } = this.#story;
    const { furthest, rooms, target } = comfort;
    if (!furthest) return 'Not reporting';
    if (!target) return formats.degrees(furthest.temperature);
    const by = Math.abs(Math.round(furthest.gap));
    if (by < 1) return 'Comfortable';
    const cold = furthest.gap < 0;
    const words = `${by}° ${comfort.comesForward ? (cold ? 'too cold' : 'too warm') : cold ? 'below' : 'above'}`;
    return rooms.length > 1 ? `${furthest.name} ${words}` : words;
  }

  get note(): string {
    const { formats, comfort } = this.#story;
    const { rooms, silent } = comfort;
    if (!rooms.length) return 'Comfort';
    if (silent.length) return `${silent.length} of ${rooms.length + silent.length} not reporting`;
    const temperatures = rooms.map(({ temperature }) => temperature);
    return rooms.length > 1 ? `Rooms ${formats.range(Math.min(...temperatures), Math.max(...temperatures))}` : `${formats.degrees(temperatures[0]!)} inside`;
  }

  /** The thermostat's line. A room that the words single out gets its own beside it, so that the two never disagree. */
  get trend(): TrendOptions {
    const { formats, system, held, now, house, comfort } = this.#story;
    const { furthest } = comfort;
    const room = this.#singledOut;
    return {
      now, formats, series: system.zones[0]!.temperatures, least: 8 * this.#degree, name: (value) => formats.degrees(value),
      band: held, description: 'Temperature at the thermostat over the last 12 hours',
      ...(room && { beside: { series: house.rooms.find(({ name }) => name === room)!.temperatures, colour: furthest!.gap > 0 ? 'var(--heat)' : 'var(--cool)' } }),
    };
  }

  /** The room named in the title. */
  get #singledOut(): string | undefined {
    const { furthest, rooms, target } = this.#story.comfort;
    return target && furthest && rooms.length > 1 && Math.abs(Math.round(furthest.gap)) >= 1 ? furthest.name : undefined;
  }

  detail = (width: number): TemplateResult => {
    const { comfort, formats, house } = this.#story;
    const { rooms, silent } = comfort;
    const { trend } = this;
    // A room's own extras carry its name, because several rooms often have a sensor called the same.
    const extras = [...house.rooms.flatMap(({ name, extras: own }) => own.map((extra) => ({ ...extra, name: `${name}: ${extra.name}` }))), ...house.extras];
    const room = this.#singledOut;
    return html`
      ${hasPast(trend)
        ? html`<small>${room ? `Thermostat and ${room} (thin)` : 'At the thermostat'}, last 12 hours</small>
          ${renderTrend(trend, width)}`
        : nothing}
      ${rooms.length + silent.length > 1
        ? html`<div class="rooms">
          ${rooms.map((room) => html`<span>${room.name}</span>${this.#scale(room, Math.round(width * 0.42))}<b>${formats.degrees(room.temperature)}</b>`)}
          ${silent.map((name) => html`<span>${name}</span><span class="quiet">not reporting</span><b>?</b>`)}
        </div>`
        : nothing}
      ${renderExtras(extras)}`;
  };

  #scale({ temperature, gap }: RoomComfort, width: number): SVGTemplateResult | typeof nothing {
    const { target } = this.#story.comfort;
    if (!target) return nothing;
    const degree = this.#degree;
    // Half a degree or so either way is the same comfort, so a single target still gets a band.
    const [low, high] = target.high - target.low < degree ? [target.low - degree, target.high + degree] : [target.low, target.high];
    return renderScale({
      low, high, from: low - 6 * degree, to: high + 6 * degree,
      value: temperature,
      colour: Math.abs(gap) < 1.5 * degree ? 'var(--ink)' : gap > 0 ? 'var(--heat)' : 'var(--cool)',
    }, width);
  }
}
