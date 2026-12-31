import { html, nothing, svg, type TemplateResult } from 'lit';
import { icon } from '../view/icons.ts';
import { AirTreatment } from './cutaway/AirTreatment.ts';
import { CloseUp } from './cutaway/CloseUp.ts';
import { Airflow, Furnace } from './cutaway/Furnace.ts';
import { HouseWindow } from './cutaway/HouseWindow.ts';
import { Outdoors } from './cutaway/Outdoors.ts';
import { OutdoorUnit } from './cutaway/OutdoorUnit.ts';
import { downward, drift, glow, halo, path, softGradient, type Drawing } from './cutaway/strokes.ts';
import type { FlowFacts } from './FlowFacts.ts';

const HEIGHT = 326;
const GROUND = 284;
const FLOOR = 278;
const CEILING = 154;
const FLUID_LINE = 'M115 184H88V268H66';

export interface PictureOptions {
  /** The first read. It sits on the sky. */
  header: TemplateResult;
  closeUp: boolean;
  onCloseUp: () => void;
}

/**
 * The Cutaway theme: a lit house cut open the way a builder would draw it, under the sky it stands in. Each circuit is
 * told apart by what it is made of: air in ducts, copper lines for the working fluid, white pipes for the burner, and a
 * soft glow for heat. Parts keep fixed places, and only what runs moves. It brings its own colours outdoors and in the
 * room, whatever the dashboard's theme.
 */
export class CutawayPicture {
  readonly #facts: FlowFacts;
  readonly #air: Airflow;
  readonly #outdoors: Outdoors;
  readonly #furnace: Furnace;
  readonly #unit: OutdoorUnit;
  readonly #treatment: AirTreatment;

  constructor(facts: FlowFacts) {
    this.#facts = facts;
    this.#air = new Airflow(facts);
    this.#outdoors = new Outdoors(facts, HEIGHT);
    this.#furnace = new Furnace(facts, this.#air);
    this.#unit = new OutdoorUnit(facts.outdoorUnit);
    this.#treatment = new AirTreatment(facts);
  }

  render({ header, closeUp, onCloseUp }: PictureOptions): TemplateResult {
    const near = new CloseUp(this.#facts, HEIGHT);
    const { dark, lampLit } = this.#outdoors;
    return html`<div class="scene ${dark ? 'dark-sky' : 'light-sky'} ${lampLit ? 'lamp-lit' : ''} ${closeUp ? 'close' : ''}">
      <div class="on-sky">${header}${this.#outside()}</div>
      <div class="frame">
        <svg class="picture" viewBox="0 0 440 ${HEIGHT}" role="img" aria-label=${this.#facts.description}>
          ${this.#defs()}
          <g class="camera" style="transform:${closeUp ? near.camera : 'none'}">${this.#drawing()}</g>
          ${closeUp ? near.lines() : nothing}
        </svg>
        ${this.#facts.statuses.length ? html`<button class="look" aria-expanded=${closeUp ? 'true' : 'false'} @click=${onCloseUp}>
          <span class="unseen">${closeUp ? 'Back to the whole house' : 'Look at the equipment up close'}</span>
          <span class="hint">${icon(closeUp ? 'zoom-out' : 'zoom-in', 15)}</span>
        </button>` : nothing}
        ${closeUp ? near.panel() : nothing}
      </div>
    </div>`;
  }

  /** What it is like outdoors, in words. In the flow of the header, so that a long headline moves it instead of covering it. */
  #outside(): TemplateResult | typeof nothing {
    const { outdoors, outdoorAir } = this.#facts;
    if (!outdoors && !outdoorAir) return nothing;
    return html`<p class="outside">
      ${outdoors ? html`<b><span class="unseen">Outdoors </span>${outdoors}</b>` : nothing}
      ${outdoorAir ? html`<span><i class=${outdoorAir.level}></i>${outdoorAir.text}<span class="unseen">, ${outdoorAir.level}</span></span>` : nothing}</p>`;
  }

  #defs(): Drawing {
    const { supply } = this.#air;
    return svg`<defs>
      ${this.#outdoors.defs()}${this.#furnace.defs()}${this.#unit.defs()}${this.#treatment.defs()}
      ${downward('plume', [[0, supply, 0.75], [1, supply, 0]])}
      ${downward('room', [[0, 'var(--room-hi)'], [1, 'var(--room-lo)']])}
      ${downward('roof', [[0, 'var(--roof-hi)'], [1, 'var(--roof-lo)']])}
      ${softGradient('lamp', '#fff0bd')}</defs>`;
  }

  #drawing(): Drawing {
    const { parts, outdoorUnit: unit } = this.#facts;
    return svg`
      ${this.#outdoors.render()}
      ${this.#heatLeaving()}
      ${this.#inside()}
      ${this.#ducts()}
      ${this.#structure()}
      ${new HouseWindow(this.#facts).render()}
      ${parts.has('burner') ? this.#burnerPipes() : nothing}
      ${unit
        ? svg`${path(FLUID_LINE, 'var(--copper-lo)', 4.5)}${path(FLUID_LINE, unit === 'cooling' || unit === 'heating' ? '#e59a5a' : 'var(--copper)', 3)}
          <g transform="translate(12 224)">${this.#unit.render()}</g>`
        : nothing}
      <g class="only-close">${this.#treatment.render()}</g>
      <g transform="translate(107 158) scale(.6)">${this.#furnace.render()}</g>
      ${this.#readings()}`;
  }

  /** Heat leaving hugs the outside of the walls and roof, wider the colder it is outdoors. */
  #heatLeaving(): Drawing {
    const share = this.#facts.throughWalls;
    if (share <= 0) return nothing;
    return svg`<g class="through-walls">
      ${glow(`M91 ${GROUND + 4}V150H64L236 62L408 150H381V${GROUND + 4}`, { colour: 'warm', width: 16 + share * 34, opacity: 0.35 + share * 0.6, box: [0, 0, 440, HEIGHT] })}
      ${([[300, 88, 340, 52], [172, 88, 132, 52], [390, 200, 430, 178], [390, 246, 432, 232]] as const).map(([x, y, x2, y2], n) =>
        drift(`M${x} ${y}Q${(x + x2) / 2 + 6} ${(y + y2) / 2 + 5} ${x2} ${y2}`, '#ffb27a', 2.4, [14, 40], 14 + n, 0.5 + share * 0.4))}</g>`;
  }

  #inside(): Drawing {
    const share = this.#facts.throughWalls;
    return svg`
      <path d="M96 ${GROUND + 8}V142L236 66L376 142V${GROUND + 8}Z" fill="var(--attic)" /><path d="M104 143H368V151H104Z" fill="var(--insulation)" />
      <rect x="104" y=${CEILING} width="67" height=${FLOOR - CEILING} fill="var(--closet)" />
      <rect x="175" y=${CEILING} width="193" height=${FLOOR - CEILING} fill="url(#room)" />
      <rect x="104" y=${GROUND} width="264" height="24" fill="var(--crawl)" />
      ${share < 0 ? glow(`M176 157H365V${FLOOR - 2}`, { colour: 'warm', width: 18, opacity: 0.4 - share * 0.5, box: [130, 110, 280, 220] }) : nothing}
      ${this.#air.plume(222, 156, 84)}${this.#air.plume(348, 156, 90)}
      ${this.#furniture()}`;
  }

  /** Only enough to say "room", in the wall's own colour. */
  #furniture(): Drawing {
    const lit = this.#outdoors.lampLit;
    return svg`
      ${lit ? halo('lamp', 203, 230, 58, 50, 0.8) : nothing}
      <g class="still"><path class="line" d="M196 278h14M203 278V230" /><path d="M193 234l4.5 -14h11l4.5 14z" class=${lit ? 'lit' : ''} /></g>
      <g class="still" transform="translate(322 278) scale(1.15)">
        <path d="M-31 -5v-14a5.5 5.5 0 0 1 11 0v3H20v-3a5.5 5.5 0 0 1 11 0v14Z" />
        <path d="M-19 -17v-9a5 5 0 0 1 5 -5H14a5 5 0 0 1 5 5v9Z" opacity=".75" /><path class="line" d="M-26 -5v5M26 -5v5" /></g>`;
  }

  #ducts(): Drawing {
    const { supply } = this.#air;
    return svg`
      ${this.#air.duct('M137 162V136Q137 130 143 130H342Q348 130 348 136V154', supply, 14)}
      ${this.#air.duct('M222 132V154', supply, 14)}
      ${this.#air.duct('M236 280V290Q236 296 230 296H143Q137 296 137 290V276', 'var(--return-air)', 14)}`;
  }

  /** Everything the saw went through is one dark colour. */
  #structure(): Drawing {
    return svg`
      <path d="M58 151L236 60L414 151L407 160L236 73L65 160Z" fill="url(#roof)" />
      ${this.#outdoors.snowy ? svg`<path d="M57 151L236 60L415 151Q412 142 402 140L244 58Q236 53 228 58L70 140Q60 142 57 151Z" fill="#fff" />` : nothing}
      <path fill="var(--cut)" d="M94 146H104V${GROUND + 28}H94ZM368 146H378V174H368ZM368 226H378V${GROUND + 28}H368ZM171 154H175V${FLOOR}H171Z" />
      <path fill="var(--cut)" d="M94 151H126V156H94ZM148 151H211V156H148ZM233 151H337V156H233ZM359 151H378V156H359ZM94 ${FLOOR}H126V${GROUND}H94ZM148 ${FLOOR}H225V${GROUND}H148ZM247 ${FLOOR}H378V${GROUND}H247ZM94 ${GROUND + 22}H378V${GROUND + 29}H94Z" />
      <path d="M226 ${FLOOR + 3}H246M212 154H232M338 154H358" stroke="var(--steel-hi)" stroke-width="3" stroke-dasharray="2.5 2" />`;
  }

  /** Exhaust out above, outside air in below. */
  #burnerPipes(): Drawing {
    return svg`
      ${[191, 226].map((y) => svg`${path(`M108 ${y}H80`, 'var(--part-lo)', 8, { cut: true })}${path(`M108 ${y}H80`, 'var(--pvc)', 5.5, { cut: true })}`)}
      ${this.#facts.heaters.get('burner')?.on
        ? [0, 1, 2].map((n) => svg`<circle class="away" style="--dx:-26px;--dy:-22px;--every:3.6s;--late:${-n * 1.2}s" cx="74" cy="189" r=${4 + n} fill="var(--puff)" />`)
        : nothing}`;
  }

  #readings(): Drawing {
    const { indoors, gap, flowText } = this.#facts;
    return svg`<g class="indoors" text-anchor="middle">
      <text x="285" y=${gap ? 200 : 208} font-size="44" font-weight="600" letter-spacing="-1">${indoors ?? '?'}</text>
      ${gap
        ? svg`<text class="small ${gap.cold ? 'cold' : 'warm'}" x="285" y="220" font-weight="600">${gap.text}</text>`
        : flowText ? svg`<text class="small" x="285" y="228">${flowText}</text>` : nothing}</g>`;
  }
}
