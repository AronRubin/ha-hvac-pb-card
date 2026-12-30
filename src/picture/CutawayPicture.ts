import { nothing, svg, type SVGTemplateResult } from 'lit';
import { icon } from '../view/icons.ts';
import type { FlowFacts } from './FlowFacts.ts';

type Drawing = SVGTemplateResult | typeof nothing;

const HULL = 'M92 206V80H72L232 14L392 80H372V206Z';
const COIL = 'M121 118L139 97L157 118';
const TUBES = 'M118 150H153a6.5 6.5 0 0 0 0 -13H129a6.5 6.5 0 0 1 0 -13H148';
const FLAME =
  'M0 0C-7 0 -9.5 -5 -8.5 -10C-7.5 -14 -4.5 -15 -4 -20C-1 -17.5 -.5 -14.5 -.8 -12.5C1.2 -14 2 -18 1 -23C6.5 -19.5 9.5 -13 8.5 -7.5C7.8 -2.5 5 0 0 0Z';
const LIQUID_LINE = 'M62 196H84V112H118';
const VAPOUR_LINE = 'M62 186H76V104H120';
/** Drawn when the fan is known to run but not how fast. */
const MIDDLE_FLOW = 0.5;

/**
 * The Cutaway theme: the house cut open the way a builder would draw it. Each circuit is told apart by what
 * it is made of: air in ducts, copper lines for the working fluid, white pipes for the burner, and soft bands
 * for heat. Parts keep fixed places. Parts at rest are faint, and only what runs moves.
 */
export class CutawayPicture {
  readonly #facts: FlowFacts;
  /** Air moves this fast along its path, in picture units a second. */
  readonly #speed: number;
  readonly #width: number;
  /** Where the supply air starts: above the source at work. */
  readonly #heatedFrom: number;
  readonly #supply: string;

  constructor(facts: FlowFacts) {
    const { mode, stage = 0, flow = MIDDLE_FLOW, moving } = facts;
    this.#facts = facts;
    this.#speed = 14 + flow * 56;
    this.#width = moving ? 4 + flow * 10 : 0;
    this.#heatedFrom = mode === 'cool' ? 108 : 136;
    this.#supply = mode ? `var(--${mode}-${stage})` : 'var(--return-air)';
  }

  render(): SVGTemplateResult {
    return svg`
      <svg class="picture" viewBox="0 0 440 244" role="img" aria-label=${this.#facts.description}>
        ${this.#gradients()}
        ${this.#heatThroughWalls()}
        ${this.#furniture()}
        ${this.#ducts()}
        ${this.#casing()}
        ${this.#facts.parts.has('air_conditioner') ? this.#airConditioner() : nothing}
        ${this.#facts.parts.has('burner') ? this.#burner() : nothing}
        ${this.#blower()}
        ${this.#facts.parts.has('filter') ? this.#filter() : nothing}
        ${this.#structure()}
        ${this.#window()}
        ${this.#heatArrows()}
        ${this.#readings()}
      </svg>`;
  }

  #gradients(): Drawing {
    return svg`<defs>
      <clipPath id="room"><path d="M184 84H364V200H184Z" /></clipPath>
      <linearGradient id="tubes" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="150" y2="122">
        <stop offset="0" stop-color="var(--flame-core)" /><stop offset="1" stop-color="var(--heat)" />
      </linearGradient>
      <linearGradient id="falling" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="84" y2="150">
        <stop offset="0" stop-color=${this.#supply} stop-opacity=".75" />
        <stop offset="1" stop-color="var(--return-air)" stop-opacity=".5" />
      </linearGradient>
    </defs>`;
  }

  /** Heat leaving hugs the outside of the walls and roof. Heat coming in hugs the inside of the room. */
  #heatThroughWalls(): Drawing {
    const share = this.#facts.throughWalls;
    const width = 1.2 + Math.abs(share) * 5;
    const bands = (d: string, opacity: number) =>
      [4, 3, 2, 1].map((n) => path(d, 'var(--glow)', 2 * n * width, { opacity }));
    return svg`
      ${share > 0 ? bands(HULL, 0.15) : nothing}
      <path d=${HULL} fill="var(--card)" />
      <path d="M0 206H440V244H0Z" fill="var(--soil)" /><path d="M92 204H372V230H92Z" fill="var(--card)" />
      ${share < 0 ? svg`<g clip-path="url(#room)">${bands('M182 82H364V200', 0.13)}</g>` : nothing}`;
  }

  /** Only enough to say "room". */
  #furniture(): Drawing {
    return svg`<g fill="var(--furniture)" stroke="var(--furniture)" stroke-linejoin="round">
      <path stroke="none" d="M306 198v-15a6 6 0 0 1 12 0v3h26v-3a6 6 0 0 1 12 0v15z" />
      <path stroke-width="3" d="M212 198h14M219 198v-46M209 152l4 -13h12l4 13z" />
    </g>`;
  }

  #ducts(): Drawing {
    const w = this.#width;
    return svg`
      ${['M139 92V65H334V84M236 65V84', 'M200 200V216H139V196'].map(
        (d) => svg`${path(d, 'var(--faint)', 20)}${path(d, 'var(--card)', 17)}`,
      )}
      ${w
        ? svg`
          ${path(`M200 194V216H139V${this.#heatedFrom}`, 'var(--return-air)', w)}
          ${path(`M139 ${this.#heatedFrom}V65H334V88`, this.#supply, w)}
          ${path('M236 65V88', this.#supply, w * 0.8)}
          ${(
            [
              ['M334 90C336 128 352 172 318 190C292 198 236 194 206 196', 2.6],
              ['M236 90C222 116 206 130 200 150C196 168 196 180 199 192', 2.4],
            ] as const
          ).map(([d, width]) => this.#drift(d, 'url(#falling)', width * (0.7 + w / 14), [30, 22], this.#speed * 0.62))}`
        : nothing}`;
  }

  #casing(): Drawing {
    const w = this.#width;
    const faulty = this.#facts.marked?.kind === 'fault';
    // Nothing known must not look like nothing running, so the outline breaks up.
    const dash = this.#facts.silent ? '3 4' : 'none';
    return svg`
      <path d="M112 92H166V198H112Z" fill="var(--metal)" stroke=${faulty ? 'var(--fault)' : 'var(--wall)'}
        stroke-width=${faulty ? 3 : 1.8} stroke-dasharray=${dash} stroke-linejoin="round" />
      ${w
        ? svg`
          ${path(`M139 198V${this.#heatedFrom}`, 'var(--return-air)', w, { opacity: 0.9 })}
          ${path(`M139 ${this.#heatedFrom}V92`, this.#supply, w)}
          ${this.#drift('M200 194V216H139V65H334V88', 'var(--card)', 1.8, [9, 23], this.#speed, 0.85)}`
        : nothing}`;
  }

  /** Outdoor unit, two copper lines, and a coil bent into an A over the air. */
  #airConditioner(): Drawing {
    const on = this.#facts.mode === 'cool';
    const line = on ? 'var(--copper)' : 'var(--faint)';
    const ink = on ? 'var(--wall)' : 'var(--faint)';
    return svg`
      ${on ? this.#outdoorHeat() : nothing}
      ${path(COIL, on ? 'var(--cold-coil)' : 'var(--metal)', 11)}
      ${path(COIL, on ? 'var(--card)' : 'var(--faint)', 11, { dash: '1.2 3' })}
      ${path(COIL, on ? 'var(--cool)' : 'var(--faint)', 3, { round: true })}
      <rect x="12" y="160" width="54" height="44" rx="3" fill="var(--metal)" stroke=${ink} stroke-width="1.8" />
      <path d="M8 206H70" stroke="var(--quiet)" stroke-width="4" />
      ${path(VAPOUR_LINE, 'var(--card)', 7, { round: true })}${path(LIQUID_LINE, 'var(--card)', 5.5, { round: true })}
      ${path(VAPOUR_LINE, line, on ? 4.4 : 2.6, { round: true })}${path(LIQUID_LINE, line, on ? 2.6 : 2, { round: true })}
      ${on ? this.#drift(VAPOUR_LINE, 'var(--cool)', 1.8, [5, 9], -20) : nothing}
      <path d="M44 169H60M44 176H60M44 183H60M44 190H60" stroke=${ink} stroke-width="1.6" />
      <circle cx="29" cy="182" r="14.5" fill="var(--card)" stroke=${ink} stroke-width="1.5" />
      <g class=${on ? 'spin' : ''} style="--every:1.1s">
        <circle cx="29" cy="182" r="13" fill="transparent" />
        ${[0, 90, 180, 270].map(
          (turn) => svg`<path transform="translate(29 182) rotate(${turn})" fill=${ink}
            d="M0 0C9.1 -2.6 7.8 -12.4 0 -11.7C2 -6.5 0 -3.9 0 0Z" />`,
        )}
        <circle cx="29" cy="182" r="2.3" fill=${ink} />
      </g>`;
  }

  /** The heat taken from the rooms, leaving through the outdoor unit. */
  #outdoorHeat(): Drawing {
    const width = 1 + (this.#facts.delivered ?? 0) * 3.5;
    return svg`
      ${[4, 3, 2, 1].map((n) => {
        const d = `M14 162V${160 - n * width * 1.6}H64V162Z`;
        return svg`<path d=${d} fill="var(--glow)" stroke="var(--glow)" stroke-width=${n * width * 0.6} stroke-linejoin="round" opacity=".14" />`;
      })}
      ${[28, 50].map((x) => arrow(x, 150, -90, 0.9, { x: 0, y: -13 }, 2.4, 0))}`;
  }

  /** Outside air in, a flame, steel tubes in the air stream, and exhaust out. The two gases never mix with room air. */
  #burner(): Drawing {
    const on = this.#facts.mode === 'heat';
    const faulty = this.#facts.marked?.about === 'burner';
    const outline = on ? 'var(--wall)' : 'var(--faint)';
    const flames = on ? ['var(--heat)', 'var(--flame-core)'] : [faulty ? 'var(--fault)' : 'var(--quiet)', 'var(--metal)'];
    return svg`
      ${['M118 150H62', 'M136 124H62'].map((d) => svg`${path(d, outline, 8)}${path(d, 'var(--card)', 5)}`)}
      ${path(TUBES, on ? 'var(--wall)' : 'var(--quiet)', 9.5, { round: true })}
      ${path(TUBES, on ? 'url(#tubes)' : 'var(--metal)', 6.5, { round: true })}
      ${on
        ? svg`
          ${this.#drift('M62 150H112', 'var(--quiet)', 2, [6, 10], 26)}
          ${this.#drift('M130 124H58', 'var(--heat)', 2, [6, 10], 26)}
          ${[0, 1, 2].map(
            (n) => svg`<circle class="away" style="--dx:-20px;--dy:-9px;--every:2.7s;--late:${-n * 0.9}s"
              cx="56" cy="122" r=${3 + n * 0.6} fill="var(--quiet)" />`,
          )}`
        : nothing}
      <g transform="translate(123 154) scale(${[0.8, 0.98, 1.15][this.#facts.stage ?? 1]!})">
        <g class=${on ? 'flicker' : ''}>
          ${flames.map((colour, n) => svg`<path d=${FLAME} transform="scale(${1 - n * 0.32})" fill=${colour} />`)}
        </g>
      </g>`;
  }

  #blower(): Drawing {
    if (this.#facts.silent) return svg`<text x="139" y="183" font-size="24" font-weight="600" text-anchor="middle" color="var(--ink-2)">?</text>`;
    const moving = this.#facts.moving;
    const ink = moving ? 'var(--ink)' : 'var(--quiet)';
    const every = (2.6 - (this.#facts.flow ?? MIDDLE_FLOW) * 1.9).toFixed(2);
    return svg`
      <path d="M139 160a14 14 0 1 0 13 19V160Z" fill="var(--card)" stroke=${ink} stroke-width="1.8" stroke-linejoin="round" />
      <g class=${moving ? 'spin' : ''} style="--every:${every}s">
        <circle cx="139" cy="174" r="11" fill="var(--card)" />
        ${Array.from(
          { length: 8 },
          (_, n) => svg`<path transform="translate(139 174) rotate(${n * 45})" d="M0 -3.1Q4.2 -5.5 1.3 -9.9" fill="none"
            stroke=${ink} stroke-width="1.9" stroke-linecap="round" />`,
        )}
        <circle cx="139" cy="174" r="2.2" fill=${ink} />
      </g>`;
  }

  #filter(): Drawing {
    const marked = this.#facts.marked?.about === 'filter';
    const ink = marked ? 'var(--warning)' : 'var(--ink-2)';
    return svg`
      <rect x="114" y="190" width="50" height="9" fill=${marked ? 'var(--warning-soft)' : 'var(--card)'} stroke=${ink} stroke-width="1.6" />
      <path d="M117 197l4 -5l4 5l4 -5l4 5l4 -5l4 5l4 -5l4 5l4 -5l4 5l4 -5" fill="none" stroke=${ink} stroke-width="1.3" stroke-linejoin="round" />`;
  }

  #structure(): Drawing {
    const { parts, mode } = this.#facts;
    return svg`
      <g fill="none" stroke="var(--wall)">
        <path d="M96 230V80M368 80V230" stroke-width="8" />
        <path d="M76 81L232 17L388 81" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" />
        <path d="M92 230H372" stroke-width="5" />
        <path d="M96 82H124M154 82H224M248 82H322M346 82H368M166 202H188M212 202H368M96 202H112M181 84V200" stroke-width="4" />
        <path d="M190 202H210" stroke-width="4" stroke-dasharray="2.5 3" />
      </g>
      ${parts.has('air_conditioner')
        ? svg`<path d="M91 104H101M91 112H101" stroke=${mode === 'cool' ? 'var(--copper)' : 'var(--faint)'} stroke-width="3.6" />`
        : nothing}
      ${parts.has('burner') ? svg`<path d="M91 124H101M91 150H101" stroke="var(--card)" stroke-width="6" />` : nothing}`;
  }

  #window(): Drawing {
    const { openings, poorAirOutside } = this.#facts;
    if (openings !== 'open')
      return svg`<rect x="363" y="112" width="10" height="42" fill="var(--card)" />
        <rect x="366" y="112" width="4" height="42" fill="var(--glass)" stroke="var(--wall)" stroke-width="1.2" />`;
    const ink = poorAirOutside ? 'var(--warning)' : 'var(--wall)';
    return svg`<rect x="363" y="112" width="10" height="42" fill="var(--card)" />
      <path d="M368 112L392 124V164L368 154Z" fill="var(--glass)" opacity=".5" />
      ${path('M368 112L392 124V164L368 154', ink, 2, { round: true })}
      ${[126, 142].map((y) => arrow(364, y, 180, 1, { x: -26, y: 0 }, 2.6, 0, poorAirOutside ? 'var(--warning)' : 'var(--ink-2)'))}`;
  }

  #heatArrows(): Drawing {
    const share = this.#facts.throughWalls;
    if (!share) return nothing;
    const size = 0.8 + Math.abs(share) * 0.7;
    return svg`${(
      [
        [384, 178, 0],
        [318, 40, -68],
        [146, 40, -112],
      ] as const
    ).map(([x, y, outward], n) => {
      const turn = (outward * Math.PI) / 180;
      const reach = share > 0 ? 12 : -12;
      const drift = { x: reach * Math.cos(turn), y: reach * Math.sin(turn) };
      return arrow(x, y, share > 0 ? outward : outward + 180, size, drift, 3.6, -n * 1.2);
    })}`;
  }

  #readings(): Drawing {
    const { indoors, gap, outdoors, sky, flowText, poorAirOutside, silent } = this.#facts;
    return svg`
      <g text-anchor="middle" class="halo">
        <text x="272" y=${gap ? 136 : 146} font-size="38" font-weight="500">${indoors ?? '?'}</text>
        ${gap ? svg`<text x="270" y="158" font-size="15" font-weight="600" color=${gap.cold ? 'var(--cool-1)' : 'var(--heat-1)'}>${gap.text}</text>` : nothing}
        ${flowText && !silent ? svg`<text class="quiet" x="270" y=${gap ? 178 : 170} font-size="15">${flowText}</text>` : nothing}
      </g>
      ${sky ? svg`<g transform="translate(396 2)" color=${poorAirOutside ? 'var(--warning)' : 'var(--ink)'}>${icon(sky, 28)}</g>` : nothing}
      ${outdoors ? svg`<text x="411" y="50" font-size="20" font-weight="500" text-anchor="middle">${outdoors}</text>` : nothing}`;
  }

  /** Dashes that travel along a path at a speed, towards its end, or its start when the speed is negative. */
  #drift(d: string, colour: string, width: number, [dash, space]: [number, number], speed: number, opacity = 1): Drawing {
    const period = dash + space;
    const style = `--travel:${speed > 0 ? -period : period}px;--every:${(period / Math.abs(speed)).toFixed(2)}s`;
    return svg`<path class="drift" style=${style} d=${d} fill="none" stroke=${colour} stroke-width=${width}
      stroke-dasharray="${dash} ${space}" stroke-linecap="round" stroke-linejoin="round" opacity=${opacity} />`;
  }
}

function path(d: string, colour: string, width: number, options: { opacity?: number; dash?: string; round?: boolean } = {}) {
  return svg`<path d=${d} fill="none" stroke=${colour} stroke-width=${width} stroke-linejoin="round"
    stroke-linecap=${options.round ? 'round' : 'butt'} stroke-dasharray=${options.dash ?? 'none'} opacity=${options.opacity ?? 1} />`;
}

/** A small chevron that drifts and fades, showing which way heat or air goes. */
function arrow(x: number, y: number, turn: number, size: number, drift: { x: number; y: number }, every: number, late: number, colour = 'var(--heat)') {
  return svg`<g class="away" style="--dx:${drift.x.toFixed(1)}px;--dy:${drift.y.toFixed(1)}px;--every:${every}s;--late:${late}s">
    <path transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" d="M-3 -5l6 5l-6 5" fill="none" stroke=${colour}
      stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></g>`;
}
