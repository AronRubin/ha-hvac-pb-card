import { html, type TemplateResult } from 'lit';
import { SPAN } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import type { Switchable } from '../model/House.ts';
import type { Series } from '../model/Series.ts';
import type { IconName } from './icons.ts';
import type { Row } from './Row.ts';
import { renderScale } from './Scale.ts';
import { renderTrend, type TrendLane } from './Trend.ts';

const percent = (value: number): string => `${Math.round(value)}%`;

/** How damp the air is, and what has been changing it: humidifier, exhaust fans and cooling. */
export class HumidityRow implements Row {
  readonly icon = 'drop';
  readonly name = 'Humidity';
  readonly tint = 'water';
  readonly #story: Story;
  readonly #reading: NonNullable<Story['humidity']>;
  readonly #lanes: TrendLane[];

  constructor(story: Story) {
    this.#story = story;
    this.#reading = story.humidity!;
    const lane = (icon: IconName, colour: string) => ({ name, past }: Switchable): TrendLane => ({
      name, icon, colour, runs: past.stretches(story.now - SPAN, story.now).filter(({ value }) => value),
    });
    const cooling = story.runs.of('cool');
    this.#lanes = [
      ...story.system.humidifiers.map(lane('drop', 'var(--cool)')),
      ...story.house.exhaustFans.map(lane('fan', 'var(--ink-2)')),
      ...(cooling.length ? [{ name: 'Cooling, dries the air', icon: 'snow' as const, colour: 'var(--cool)', runs: cooling }] : []),
    ];
  }

  get warning(): boolean {
    const { value, band, dampness } = this.#reading;
    return dampness === 'damp' || (dampness === 'high for the cold' && value >= band.high + 15);
  }

  get title(): string {
    return `${percent(this.#reading.value)} humidity`;
  }

  get note(): string {
    const { dampness } = this.#reading;
    if (dampness !== 'good') return dampness[0]!.toUpperCase() + dampness.slice(1);
    const times = this.#story.system.humidifiers.length ? this.#lanes[0]!.runs.length : 0;
    return times ? `Good, humidified ${times > 2 ? `${times}×` : times > 1 ? 'twice' : 'once'}` : 'Good';
  }

  scale = (width: number) => {
    const { band, value } = this.#reading;
    return renderScale({ from: 10, to: 75, low: band.low, high: band.high, dots: [{ value, colour: 'var(--ink)' }], names: [band.low, band.high].map((edge) => ({ value: edge, text: percent(edge) })) }, width);
  };

  detail = (width: number): TemplateResult => {
    const { now, formats } = this.#story;
    const { low, high } = this.#reading.band;
    return html`<small>${this.#reading.room ?? 'At the thermostat'}, last 12 hours</small>
      ${renderTrend({
        now, formats, series: this.#past(), least: 24, name: percent, lanes: this.#lanes,
        band: [{ from: now - SPAN, to: now, low, high }], description: this.#description(),
      }, width)}
      <p class="note">${this.#advice()}</p>`;
  };

  #past(): Series<number> {
    const { room } = this.#reading;
    if (room === undefined) return this.#story.system.zones[0]!.humidities;
    return this.#story.house.rooms.find(({ name }) => name === room)!.humidities;
  }

  #description(): string {
    const ran = this.#lanes.map(({ name, runs }) => `${name} ran ${runs.length} times`).join(', ');
    return `Humidity over the last 12 hours, now ${percent(this.#reading.value)}.${ran ? ` ${ran}.` : ''}`;
  }

  #advice(): string {
    const { band, dampness, coldest } = this.#reading;
    const { formats, system } = this.#story;
    const high = Math.round(band.high);
    switch (dampness) {
      case 'high for the cold': {
        const adding = system.humidifiers.length > 0 && this.#lanes[0]!.runs.length > 0;
        const what = adding ? `Turning the humidifier down to ${high}% helps` : 'Airing briefly or running an exhaust fan helps';
        return `With ${formats.degrees(coldest!)} coming, water can collect on ordinary windows above about ${high}%. ${what}.`;
      }
      case 'damp':
        return 'Above 60% for long, mould can grow. Cooling, a dehumidifier or an exhaust fan dries the air.';
      case 'a little damp':
        return '30 to 50% is the usual advice. Up to 60% is no harm for a while.';
      case 'dry':
        return `Dry air is mostly a matter of comfort.${system.humidifiers.length ? ` The humidifier can go up to ${high}% in this weather.` : ''}`;
      case 'good':
        return `${Math.round(band.low)} to ${high}% suits this weather.`;
    }
  }
}
