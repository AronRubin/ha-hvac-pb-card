import { html, svg, type TemplateResult } from 'lit';
import type { Story } from '../analysis/Story.ts';
import type { RoomComfort } from '../analysis/Comfort.ts';
import type { Row } from './Row.ts';

/** Each room as a dot against the band being held. Only the room that stands out is named. */
export class ComfortRow implements Row {
  readonly icon = 'thermometer';
  readonly name = 'Comfort';
  readonly #story: Story;

  constructor(story: Story) {
    this.#story = story;
  }

  get emphasis() {
    return this.#story.comfort.comesForward ? ('strong' as const) : undefined;
  }

  get words(): string {
    const { comfort, formats } = this.#story;
    const { furthest, rooms, silent } = comfort;
    if (!furthest) return 'Not reporting';
    if (silent.length) return `${rooms.length} of ${rooms.length + silent.length} rooms`;
    if (Math.abs(furthest.gap) < 0.5) return 'On target';
    return rooms.length > 1 && comfort.comesForward ? `${furthest.name} ${formats.gap(furthest.gap)}` : formats.gap(furthest.gap);
  }

  get strip(): TemplateResult {
    return html`<svg viewBox="0 0 150 24" width="150" height="24" aria-hidden="true">${this.#track(150, this.#story.comfort.rooms)}</svg>`;
  }

  detail = (): TemplateResult => {
    const { comfort, formats } = this.#story;
    const { target, silent } = comfort;
    return html`
      ${target ? html`<p class="quiet">Holding ${formats.range(target.low, target.high)}</p>` : ''}
      <div class="rooms">
        ${comfort.rooms.map(
          (room) => html`<span>${room.name}</span>
            <svg viewBox="0 0 150 20" height="20" aria-hidden="true">${this.#track(150, [room], 20)}</svg>
            <b>${formats.degrees(room.temperature)}</b>`,
        )}
        ${silent.map((name) => html`<span>${name}</span><span class="quiet">not reporting</span><b>?</b>`)}
      </div>`;
  };

  #track(width: number, rooms: RoomComfort[], height = 24) {
    const { comfort, house } = this.#story;
    const degree = house.temperatureUnit === '°C' ? 5 / 9 : 1;
    const target = comfort.target ?? { low: rooms[0]?.temperature ?? 0, high: rooms[0]?.temperature ?? 0 };
    // Half a degree or so either way is the same comfort, so a single target still gets a band.
    const [low, high] = [Math.min(target.low, (target.low + target.high) / 2 - 1.5 * degree), Math.max(target.high, (target.low + target.high) / 2 + 1.5 * degree)];
    const [from, to] = [low - 4.5 * degree, high + 4.5 * degree];
    const x = (t: number) => 8 + ((Math.max(from, Math.min(to, t)) - from) / (to - from)) * (width - 16);
    const middle = height / 2;
    return svg`
      ${comfort.target ? svg`<rect x=${x(low)} y=${middle - 7} width=${x(high) - x(low)} height="14" rx="3" fill="var(--line)" />` : ''}
      <line x1="4" x2=${width - 4} y1=${middle} y2=${middle} stroke="var(--quiet)" />
      ${rooms.map(({ temperature, gap }) => {
        const colour = Math.abs(gap) < 1.5 * degree ? 'var(--ink-2)' : gap > 0 ? 'var(--heat)' : 'var(--cool)';
        return svg`<circle cx=${x(temperature)} cy=${middle} r="5" fill=${colour} stroke="var(--card)" stroke-width="1.5" />`;
      })}`;
  }
}
