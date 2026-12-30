import { html, nothing, svg, type TemplateResult } from 'lit';
import { HOUR } from '../analysis/Runs.ts';
import type { Story } from '../analysis/Story.ts';
import type { Switchable } from '../model/House.ts';
import { Series } from '../model/Series.ts';
import { icon, type IconName } from './icons.ts';
import type { Row } from './Row.ts';

interface Lane {
  name: string;
  icon: IconName;
  colour: string;
  runs: { from: number; to: number }[];
}

const SPAN = 12 * HOUR;
const LEFT = 34;
const TOP = 12;
const CURVE = 70;

/** How damp the air is, and what has been changing it: humidifier, exhaust fans and cooling. */
export class HumidityRow implements Row {
  readonly icon = 'drop';
  readonly name = 'Humidity';
  readonly #story: Story;
  readonly #reading: NonNullable<Story['humidity']>;
  readonly #width: number;
  readonly #lanes: Lane[];

  constructor(story: Story, width: number) {
    this.#story = story;
    this.#reading = story.humidity!;
    this.#width = width;
    const lane = (iconName: IconName, colour: string) => ({ name, past }: Switchable): Lane => ({
      name,
      icon: iconName,
      colour,
      runs: past.stretches(story.now - SPAN, story.now).filter(({ value }) => value),
    });
    const cooling = story.runs.of('cool');
    this.#lanes = [
      ...story.system.humidifiers.map(lane('drop', 'var(--cool)')),
      ...story.house.exhaustFans.map(lane('fan', 'var(--ink-2)')),
      ...(cooling.length ? [{ name: 'Cooling, dries the air', icon: 'snow' as const, colour: 'var(--cool)', runs: cooling }] : []),
    ];
  }

  get emphasis() {
    const { value, band, dampness } = this.#reading;
    return dampness === 'damp' || (dampness === 'high for the cold' && value >= band.high + 15) ? ('warning' as const) : undefined;
  }

  get words(): string {
    const { value, dampness } = this.#reading;
    const level = `${Math.round(value)}%`;
    return dampness === 'good' ? level : `${level}, ${dampness}`;
  }

  get strip(): TemplateResult {
    const lanes = this.#lanes.slice(0, 3);
    const x = (at: number) => 6 + ((at - this.#story.now + SPAN) / SPAN) * 137;
    return html`<svg viewBox="0 0 150 24" width="150" height="24" aria-hidden="true">
      ${lanes.map(({ runs, colour }, n) => svg`<g>${laneOf(runs, colour, x, (24 * (n + 0.5)) / lanes.length, 6)}</g>`)}
      ${lanes.length ? svg`<line x1="143" x2="143" y1="1" y2="23" stroke="var(--ink)" stroke-width="1.5" />` : nothing}
    </svg>`;
  }

  detail = (): TemplateResult => {
    const { now, formats } = this.#story;
    const { band, value } = this.#reading;
    const points = this.#past().stretches(now - SPAN, now).filter((s): s is typeof s & { value: number } => s.value !== undefined);
    const all = [value, band.low, band.high, ...points.map((p) => p.value)];
    const [least, most] = [Math.max(0, Math.min(...all) - 6), Math.min(100, Math.max(...all) + 6)];
    const right = this.#width - 40;
    const x = (at: number) => LEFT + ((at - now + SPAN) / SPAN) * (right - LEFT);
    const y = (humidity: number) => TOP + (1 - (humidity - least) / (most - least)) * CURVE;
    const lanesTop = TOP + CURVE + 22;
    const height = lanesTop + this.#lanes.length * 32 + 14;
    const line = points.map(({ from, to, value: v }) => `${x(from)},${y(v)} ${x(to)},${y(v)}`).join(' ');
    return html`
      <svg width=${this.#width} height=${height} viewBox="0 0 ${this.#width} ${height}" role="img" aria-label=${this.#description()}>
        <rect x=${LEFT} y=${y(band.high)} width=${right - LEFT} height=${y(band.low) - y(band.high)} fill="var(--soft)" />
        ${[band.high, band.low].map((edge) => svg`<text class="quiet" x="0" y=${y(edge) + 4} font-size="12">${Math.round(edge)}%</text>`)}
        <polyline points=${line} fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" />
        <circle cx=${right} cy=${y(value)} r="4" fill="var(--ink)" />
        <text x=${right + 8} y=${y(value) + 4} font-size="13" font-weight="600">${Math.round(value)}%</text>
        ${this.#lanes.map(({ name, icon: symbol, colour, runs }, n) => {
          const top = lanesTop + n * 32;
          return svg`<g color=${colour} transform="translate(6 ${top - 13})">${icon(symbol, 16)}</g>
            <text class="quiet" x=${LEFT} y=${top} font-size="12">${name}</text>${laneOf(runs, colour, x, top + 11, 8, LEFT, right)}`;
        })}
        ${[12, 6, 0].map(
          (hours) => svg`<text class="quiet" x=${x(now - hours * HOUR)} y=${height - 2} font-size="12"
            text-anchor=${hours === 12 ? 'start' : 'middle'}>${hours ? formats.time(now - hours * HOUR) : 'now'}</text>`,
        )}
      </svg>
      <p class="note">${this.#advice()}</p>`;
  };

  #past(): Series<number> {
    const zone = this.#story.system.zones[0]!;
    if (this.#reading.room === undefined) return zone.humidities;
    return this.#story.house.rooms.find(({ name }) => name === this.#reading.room)!.humidities;
  }

  #description(): string {
    const ran = this.#lanes.map(({ name, runs }) => `${name} ran ${runs.length} times`).join(', ');
    return `Humidity over the last 12 hours, now ${Math.round(this.#reading.value)}%.${ran ? ` ${ran}.` : ''}`;
  }

  #advice(): string {
    const { band, dampness, coldest } = this.#reading;
    const { formats, system } = this.#story;
    const high = Math.round(band.high);
    switch (dampness) {
      case 'high for the cold': {
        const adding = this.#lanes.some(({ icon: symbol, runs }) => symbol === 'drop' && runs.length);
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

function laneOf(
  runs: Lane['runs'], colour: string, x: (at: number) => number, middle: number, height: number, from = 6, to = 143,
) {
  return svg`<line x1=${from} x2=${to} y1=${middle} y2=${middle} stroke="var(--line)" stroke-width="2" />
    ${runs.map((run) => svg`<rect x=${x(run.from)} y=${middle - height / 2} width=${Math.max(3, x(run.to) - x(run.from))} height=${height} rx="1.5" fill=${colour} />`)}`;
}
