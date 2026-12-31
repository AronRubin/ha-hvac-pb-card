import { nothing, svg } from 'lit';
import type { Daylight, FlowFacts, Weather } from '../FlowFacts.ts';
import { downward, halo, softGradient, type Drawing } from './strokes.ts';

type Shades = readonly [top: string, middle: string, low: string];

const CLEAR: Record<Daylight, Shades> = {
  night: ['#0d1830', '#1d3052', '#3c5273'],
  dawn: ['#7fa3cc', '#ecc0a8', '#ffdfb4'],
  day: ['#6fb0e2', '#a9d3ef', '#e2f1f7'],
  dusk: ['#27375f', '#7a567a', '#f0a06c'],
};
const GREY: Record<Daylight, Shades> = {
  night: ['#161d2a', '#27303f', '#414b5b'],
  dawn: ['#a7b1bd', '#c6c6c8', '#e2d8cd'],
  day: ['#a3b3c0', '#c3ced6', '#e0e6e8'],
  dusk: ['#2f374b', '#4f4b60', '#a98d85'],
};
const STORM: Record<Daylight, Shades> = {
  night: ['#0e131d', '#1b222e', '#333b48'],
  dawn: ['#333d4a', '#4a5664', '#8b9095'],
  day: ['#35404b', '#4c5964', '#9aa4a9'],
  dusk: ['#1f2634', '#3b3d49', '#6f6468'],
};

/** The sky reaches this far above the picture, for when the words on it need more room. */
const ABOVE = 160;
/** Nearer to the ground than this, stars are lost in the haze. */
const STARS_TO = 190;
const WIDTH = 440;

/** Scattered but always the same, so drops neither line up nor jump. */
const scatter = (n: number, salt: number): number => {
  const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** None lies behind the house or its glow, where it would look like a hole in the roof. */
const STARS = Array.from({ length: 90 }, (_, n) => [Math.round(scatter(n, 5) * WIDTH), Math.round(scatter(n, 6) * (STARS_TO + ABOVE) - ABOVE)] as const)
  .filter(([x, y]) => y < 15 + Math.abs(x - 236) / 2 || x < 25);

/** What stands and falls around the house. It shows what the system works against. Nothing in it moves. */
export class Outdoors {
  readonly #facts: FlowFacts;
  readonly #weather: Weather;
  readonly #height: number;
  readonly #ground: number;
  /** How much lower the ground lies than under a house of one storey. */
  readonly #lower: number;
  readonly #shades: Shades;
  /** Whether light words or dark ones read on this sky. */
  readonly dark: boolean;
  /** Whether the lamp is on indoors. */
  readonly lampLit: boolean;

  constructor(facts: FlowFacts, height: number, ground: number, lower: number) {
    this.#ground = ground;
    this.#lower = lower;
    const { weather, daylight } = facts;
    this.#facts = facts;
    this.#weather = weather;
    this.#height = height;
    const storm = weather.cover === 'storm';
    const grey = storm || weather.cover === 'overcast' || weather.cover === 'fog';
    this.#shades = (storm ? STORM : grey ? GREY : CLEAR)[daylight];
    this.dark = storm || daylight === 'night' || daylight === 'dusk';
    this.lampLit = grey || daylight !== 'day';
  }

  defs(): Drawing {
    return svg`${downward('sky', this.#shades.map((shade, n) => [n * 0.42, shade] as const))}
      ${softGradient('sun', this.#facts.daylight === 'day' ? '#fff3bf' : '#ffcf8a')}${softGradient('moon', '#cfe0ff')}
      ${downward('fog', [[0, '#fff', 0], [0.5, '#fff', 1], [1, '#fff', 0]])}
      ${downward('shade', [[0, '#0b1220', 0.5], [0.72, '#0b1220', 0.5], [1, '#0b1220', 0]])}
      ${downward('earth', [[0, 'var(--earth-hi)'], [1, 'var(--earth-lo)']])}`;
  }

  render(): Drawing {
    const { feels, outdoorAir } = this.#facts;
    const wash = (colour: string, opacity: number, to = this.#height) =>
      svg`<rect y=${-ABOVE} width=${WIDTH} height=${to + ABOVE} fill=${colour} opacity=${opacity} />`;
    return svg`
      ${wash(this.#shades[0], 1, 1)}<rect width=${WIDTH} height=${this.#height} fill="url(#sky)" />
      ${feels === 'cold' ? wash('#7fb4ea', 0.16) : feels === 'hot' ? wash('#ffb45c', 0.2) : nothing}
      ${this.#sky()}
      ${this.#hills()}
      ${outdoorAir && outdoorAir.level !== 'good' ? wash('#c08a45', outdoorAir.level === 'poor' ? 0.42 : 0.16, this.#ground) : nothing}
      ${this.#weather.cover === 'fog'
        ? [70, 130, 190, 240].map((y, n) => svg`<rect y=${y - 16} width=${WIDTH} height="72" fill="url(#fog)" opacity=${this.dark ? 0.16 : 0.4 + n * 0.06} />`)
        : nothing}
      ${this.dark && this.#busy ? svg`<rect y=${-ABOVE} width=${WIDTH} height=${ABOVE + 150} fill="url(#shade)" />` : nothing}
      ${this.#earth()}`;
  }

  #sky(): Drawing {
    const { daylight, sunUp } = this.#facts;
    const { cover, falling, lightning, windy } = this.#weather;
    const open = cover === 'clear' || cover === 'partly';
    const puff = this.dark ? '#8d9bb5' : '#fff';
    const cloud = (x: number, y: number, size: number, opacity: number) =>
      svg`<path transform="translate(${x} ${y}) scale(${size})" fill=${puff} opacity=${opacity}
        d="M-34 12a13 13 0 0 1 3 -25a20 20 0 0 1 37 -8a15 15 0 0 1 24 12a11 11 0 0 1 2 21z" />`;
    const { dark } = this;
    return svg`
      ${open && daylight === 'night'
        ? svg`<g fill="#fff">${STARS.map(([x, y], n) => svg`<circle cx=${x} cy=${y} r=${0.6 + (n % 3) * 0.35} opacity=${0.35 + (n % 4) * 0.16} />`)}</g>
          ${halo('moon', 398, 88, 40, 40, 0.3)}<path transform="translate(398 88)" d="M4 -13A13 13 0 1 0 13 4A10.5 10.5 0 0 1 4 -13Z" fill="#f3f0dc" />`
        : nothing}
      ${open && sunUp
        ? svg`${halo('sun', 398, 88, 52)}<circle cx="398" cy="88" r="13" fill=${daylight === 'day' ? '#fff6cf' : '#ffe2a6'} />`
        : nothing}
      ${cover === 'partly' ? svg`${cloud(384, 100, 0.7, dark ? 0.55 : 0.95)}${cloud(330, 74, 0.55, dark ? 0.3 : 0.7)}` : nothing}
      ${cover === 'overcast' || cover === 'storm'
        ? svg`${cloud(392, 92, 0.95, dark ? 0.4 : 0.85)}${cloud(300, 62, 0.85, dark ? 0.22 : 0.55)}${cloud(130, 72, 0.75, dark ? 0.2 : 0.45)}`
        : nothing}
      ${cover === 'storm' ? svg`${cloud(236, 40, 1.4, 0.2)}${cloud(40, 34, 1.2, 0.12)}` : nothing}
      ${lightning ? svg`<path d="M402 104l-12 20h9l-7 20l20 -27h-10l8 -13z" fill="#ffe27a" />` : nothing}
      ${falling && falling !== 'snow' ? this.#rain(falling === 'heavy rain' ? 120 : falling === 'rain' ? 64 : 30) : nothing}
      ${falling === 'snow' || falling === 'sleet' ? this.#snow(falling === 'snow' ? 80 : 40) : nothing}
      ${windy
        ? [104, 128, 176].map((y) => svg`<path d="M-20 ${y}C60 ${y - 12} 90 ${y + 10} 150 ${y - 2}S300 ${y - 12} 460 ${y}" fill="none" stroke="#fff"
            stroke-width="1.8" stroke-dasharray="60 ${y}" stroke-linecap="round" opacity=".6" />`)
        : nothing}`;
  }

  #rain(drops: number): Drawing {
    const d = Array.from({ length: drops }, (_, n) =>
      `M${(scatter(n, 1) * 446).toFixed(1)} ${(scatter(n, 2) * (this.#ground + 80) - 80).toFixed(1)}l-3.5 11`).join('');
    return svg`<path d=${d} stroke=${this.dark ? '#e8f2ff' : '#5f7c96'} stroke-width="1.3" stroke-linecap="round" opacity=".55" />`;
  }

  #snow(flakes: number): Drawing {
    return svg`<g fill="#fff" opacity=".9">${Array.from({ length: flakes }, (_, n) => svg`<circle cx=${(scatter(n, 3) * WIDTH).toFixed(1)}
      cy=${(scatter(n, 4) * (this.#ground + 80) - 80).toFixed(1)} r=${1.1 + (n % 3) * 0.55} />`)}</g>`;
  }

  /** Hills and trees, tinted by the season it feels like. */
  #hills(): Drawing {
    const { feels } = this.#facts;
    const [far, near] = this.dark
      ? ['#26364a', '#15212f']
      : { cold: ['#b3c3cd', '#7f959b'], mild: ['#a5c3bf', '#7fa07d'], hot: ['#c9bf95', '#9a9a62'] }[feels];
    return svg`<g transform="translate(0 ${this.#lower})">
      <path d="M0 236C60 208 120 226 190 214S330 192 440 222V300H0Z" fill=${far} opacity=".75" />
      <g fill=${near}><path d="M0 268C70 250 150 262 230 258S370 250 440 262V300H0Z" />
        ${([[18, 268, 0.95], [44, 272, 0.62], [424, 270, 1.05], [400, 274, 0.6]] as const).map(
          ([x, y, size]) => svg`<g transform="translate(${x} ${y}) scale(${size}) ${this.#weather.windy ? 'skewX(-9)' : ''}">
            <path d="M0 -58L9 -38H5L14 -20H8L18 0H-18L-8 -20H-14L-5 -38H-9Z" />
            ${this.snowy ? svg`<path d="M0 -58L9 -38Q0 -43 -9 -38ZM5 -38L14 -20Q0 -27 -14 -20L-5 -38Z" fill="#fff" opacity=".9" />` : nothing}</g>`,
        )}</g></g>`;
  }

  #earth(): Drawing {
    const { snowy } = this;
    return svg`<path d="M0 ${this.#ground}H440V${this.#height}H0Z" fill="url(#earth)" />
      <path d="M0 ${this.#ground}H440" stroke=${snowy ? '#fff' : this.#facts.feels === 'cold' ? '#a9bcb4' : 'var(--grass)'} stroke-width=${snowy ? 9 : 5} />`;
  }

  /** Clouds, rain or haze lie where the words are, so the sky behind the words needs shade to keep them readable. */
  get #busy(): boolean {
    const { cover, falling } = this.#weather;
    const { outdoorAir } = this.#facts;
    return cover === 'storm' || cover === 'fog' || !!falling || (!!outdoorAir && outdoorAir.level !== 'good');
  }

  get snowy(): boolean {
    return this.#weather.falling === 'snow';
  }
}
