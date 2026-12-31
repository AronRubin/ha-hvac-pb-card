import { nothing, svg } from 'lit';
import type { FlowFacts } from '../FlowFacts.ts';
import { drift, path, type Drawing } from './strokes.ts';

const TOP = 174;
const HEIGHT = 52;
const FOOT = TOP + HEIGHT;
const MIDDLE = TOP + HEIGHT / 2;

/**
 * A window in the right wall, cut through like the rest of the house: each sash is two rails with a line of glass
 * between, one above the other. Open, the bottom sash is pushed up beside the top one and the curtain blows in.
 */
export class HouseWindow {
  readonly #open: boolean;
  readonly #poorAir: boolean;

  constructor({ openings, outdoorAir }: FlowFacts) {
    this.#open = openings === 'open';
    this.#poorAir = outdoorAir?.level === 'poor';
  }

  render(): Drawing {
    const open = this.#open;
    return svg`
      <rect x="367.5" y=${TOP} width="11" height=${HEIGHT} fill="url(#sky)" />
      ${sash(374, TOP, MIDDLE + 2.5)}${open ? sash(366, TOP + 3, MIDDLE + 5.5) : sash(366, MIDDLE - 2.5, FOOT)}
      <path d="M363 ${TOP - 2}H384M361 ${FOOT + 2}H386" stroke="#fff" stroke-width="4.5" stroke-linecap="round" />
      <path d="M359 ${TOP - 6}H368" stroke="#7a5a3c" stroke-width="2" />
      ${open ? this.#blownCurtain() : this.#hangingCurtain()}
      <circle cx="359" cy=${TOP - 6} r="3.8" fill="#7a5a3c" /><circle cx="359" cy=${TOP - 6} r="1.3" fill="#c9a77c" />
      ${open ? this.#incomingAir() : nothing}`;
  }

  #hangingCurtain(): Drawing {
    const hang = 'M359 168C361.5 186 356.5 198 359 210S358 224 359 232';
    return svg`${path(hang, '#a88452', 4.4, { cut: true })}${path(hang, '#fffaf0', 2.6, { cut: true })}`;
  }

  /** It shows a couple of pleats, and stays clear of the temperature. */
  #blownCurtain(): Drawing {
    return svg`
      <path d="M356.5 168C357 184 354 193 346 201C341 206 339 211 338 217Q341 222 344.5 218.5Q347 224 351 220Q354 224 357 220C357 212 363 200 362 168Z"
        fill="#fffaf0" stroke="#a88452" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M358.5 171C358.5 188 355 197 350 204S345 213 344.5 218M360.3 171C361 190 358 200 354.5 207S351.5 215 351 219.5"
        fill="none" stroke="#c4a473" stroke-width="1.3" stroke-linecap="round" />`;
  }

  #incomingAir(): Drawing {
    const colour = this.#poorAir ? '#a5631a' : '#2c8268';
    return svg`${[0.72, 0.9].map((share, n) => {
      const y = TOP + HEIGHT * share;
      return drift(`M412 ${y - 6}C396 ${y - 7} 382 ${y} ${362 - n * 6} ${y + n * 2}`, colour, 2.6, [18, 14 + n * 5], 30);
    })}`;
  }
}

const sash = (x: number, top: number, bottom: number) => svg`
  <rect x=${x + 1.5} y=${top + 2} width="4" height=${bottom - top - 4} fill="#8fd0f0" />
  <path d="M${x} ${top + 2.5}h7M${x} ${bottom - 2.5}h7" stroke="#fff" stroke-width="5" />`;
