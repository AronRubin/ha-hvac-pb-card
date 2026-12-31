import { nothing, svg } from 'lit';
import { drift, path, type Drawing } from './strokes.ts';

export interface WindowOptions {
  open: boolean;
  /** Poor air outside colours what comes in. */
  poorAir: boolean;
  top: number;
  height: number;
}

/** The height the curtains were drawn at. A lower window has shorter ones. */
const DRAWN = 52;

/**
 * A window in the right wall, cut through like the rest of the house: each sash is two rails with a line of glass
 * between, one above the other. Open, the bottom sash is pushed up beside the top one and the curtain blows in.
 */
export class HouseWindow {
  readonly #open: boolean;
  readonly #poorAir: boolean;
  readonly #top: number;
  readonly #height: number;

  constructor({ open, poorAir, top, height }: WindowOptions) {
    this.#open = open;
    this.#poorAir = poorAir;
    this.#top = top;
    this.#height = height;
  }

  /** The hole it needs in the wall. */
  get hole(): readonly [top: number, foot: number] {
    return [this.#top, this.#foot];
  }

  get #foot(): number {
    return this.#top + this.#height;
  }

  render(): Drawing {
    const open = this.#open;
    const [top, foot] = this.hole;
    const middle = (top + foot) / 2;
    return svg`
      <rect x="367.5" y=${top} width="11" height=${this.#height} fill="url(#sky)" />
      ${sash(374, top, middle + 2.5)}${open ? sash(366, top + 3, middle + 5.5) : sash(366, middle - 2.5, foot)}
      <path d="M363 ${top - 2}H384M361 ${foot + 2}H386" stroke="#fff" stroke-width="4.5" stroke-linecap="round" />
      <path d="M359 ${top - 6}H368" stroke="#7a5a3c" stroke-width="2" />
      ${open ? this.#blownCurtain() : this.#hangingCurtain()}
      <circle cx="359" cy=${top - 6} r="3.8" fill="#7a5a3c" /><circle cx="359" cy=${top - 6} r="1.3" fill="#c9a77c" />
      ${open ? this.#incomingAir() : nothing}`;
  }

  /** So far down the window, in the height the curtains were drawn at. */
  #down(distance: number): number {
    return Number((this.#top + (distance * this.#height) / DRAWN).toFixed(1));
  }

  #hangingCurtain(): Drawing {
    const y = (distance: number) => this.#down(distance);
    const hang = `M359 ${this.#top - 6}C361.5 ${y(12)} 356.5 ${y(24)} 359 ${y(36)}S358 ${y(50)} 359 ${this.#foot + 6}`;
    return svg`${path(hang, '#a88452', 4.4, { cut: true })}${path(hang, '#fffaf0', 2.6, { cut: true })}`;
  }

  /** It shows a couple of pleats, and stays clear of the temperature. */
  #blownCurtain(): Drawing {
    const y = (distance: number) => this.#down(distance);
    const [rod, pleat] = [this.#top - 6, this.#top - 3];
    return svg`
      <path d="M356.5 ${rod}C357 ${y(10)} 354 ${y(19)} 346 ${y(27)}C341 ${y(32)} 339 ${y(37)} 338 ${y(43)}Q341 ${y(48)} 344.5 ${y(44.5)}Q347 ${y(50)} 351 ${y(46)}Q354 ${y(50)} 357 ${y(46)}C357 ${y(38)} 363 ${y(26)} 362 ${rod}Z"
        fill="#fffaf0" stroke="#a88452" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M358.5 ${pleat}C358.5 ${y(14)} 355 ${y(23)} 350 ${y(30)}S345 ${y(39)} 344.5 ${y(44)}M360.3 ${pleat}C361 ${y(16)} 358 ${y(26)} 354.5 ${y(33)}S351.5 ${y(41)} 351 ${y(45.5)}"
        fill="none" stroke="#c4a473" stroke-width="1.3" stroke-linecap="round" />`;
  }

  #incomingAir(): Drawing {
    return svg`${[0.72, 0.9].map((share, n) => {
      const y = this.#top + this.#height * share;
      return drift(`M412 ${y - 6}C396 ${y - 7} 382 ${y} ${362 - n * 6} ${y + n * 2}`, airColour(this.#poorAir), 2.6, [18, 14 + n * 5], 30);
    })}`;
  }

  /** One in the back wall of a room without an outer wall in the picture. Drawn only while open, which is when it matters. */
  static inBackWall(x: number, y: number, poorAir: boolean): Drawing {
    const [width, height] = [28, 18];
    return svg`
      <rect x=${x} y=${y} width=${width} height=${height} fill="url(#sky)" stroke="#fff" stroke-width="3" />
      <rect x=${x + 2} y=${y + 1.5} width=${width - 4} height=${height * 0.38} fill="#8fd0f0" stroke="#fff" stroke-width="2" />
      <path d="M${x - 3} ${y + height + 1.5}h${width + 6}" stroke="#fff" stroke-width="3.5" stroke-linecap="round" />
      ${[9, 14].map((down, n) => drift(`M${x + width - 3} ${y + down}C${x + 14} ${y + down - 2} ${x} ${y + down + 2} ${x - 18 - n * 6} ${y + down + 1}`,
        airColour(poorAir), 2.4, [12, 11 + n * 4], 24))}`;
  }
}

const airColour = (poor: boolean): string => (poor ? '#a5631a' : '#2c8268');

const sash = (x: number, top: number, bottom: number) => svg`
  <rect x=${x + 1.5} y=${top + 2} width="4" height=${bottom - top - 4} fill="#8fd0f0" />
  <path d="M${x} ${top + 2.5}h7M${x} ${bottom - 2.5}h7" stroke="#fff" stroke-width="5" />`;
