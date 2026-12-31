import { html, nothing, type SVGTemplateResult, type TemplateResult } from 'lit';
import type { RoomComfort } from '../analysis/Comfort.ts';
import type { Story } from '../analysis/Story.ts';
import type { Row } from './Row.ts';
import { renderScale } from './Scale.ts';
import { renderTrend } from './Trend.ts';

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

  scale = (width: number) => this.#scale(this.#story.comfort.rooms, width, true);

  detail = (width: number): TemplateResult => {
    const { comfort, formats, system, held, now } = this.#story;
    const { rooms, silent } = comfort;
    return html`
      ${system.zones[0]!.temperatures.points.length
        ? html`<small>At the thermostat, last 12 hours</small>
          ${renderTrend({
            now, formats, series: system.zones[0]!.temperatures, least: 8 * this.#degree, name: (value) => formats.degrees(value),
            band: held, description: 'Temperature at the thermostat over the last 12 hours',
          }, width)}`
        : nothing}
      ${rooms.length + silent.length > 1
        ? html`<div class="rooms">
          ${rooms.map((room) => html`<span>${room.name}</span>${this.#scale([room], Math.round(width * 0.42), false)}<b>${formats.degrees(room.temperature)}</b>`)}
          ${silent.map((name) => html`<span>${name}</span><span class="quiet">not reporting</span><b>?</b>`)}
        </div>`
        : nothing}`;
  };

  #scale(rooms: RoomComfort[], width: number, named: boolean): SVGTemplateResult | typeof nothing {
    const { target } = this.#story.comfort;
    if (!target || !rooms.length) return nothing;
    const degree = this.#degree;
    // Half a degree or so either way is the same comfort, so a single target still gets a band.
    const [low, high] = target.high - target.low < degree ? [target.low - degree, target.high + degree] : [target.low, target.high];
    return renderScale({
      low, high, from: low - 6 * degree, to: high + 6 * degree,
      dots: rooms.map(({ temperature, gap }) => ({
        value: temperature,
        colour: Math.abs(gap) < 1.5 * degree ? 'var(--ink)' : gap > 0 ? 'var(--heat)' : 'var(--cool)',
      })),
      ...(named && { names: (target.high - target.low < degree ? [target.low] : [low, high]).map((value) => ({ value, text: this.#story.formats.degrees(value) })) }),
    }, width);
  }
}
