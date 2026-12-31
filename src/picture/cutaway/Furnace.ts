import { nothing, svg } from 'lit';
import type { FlowFacts } from '../FlowFacts.ts';
import { downward, drift, glow, halo, path, softGradient, type Drawing } from './strokes.ts';

const TUBES = 'M24 117H70a8 8 0 0 0 0 -16H36a8 8 0 0 1 0 -16H72a9 9 0 0 0 0 -18H62';
const COIL = 'M22 48L50 16L78 48';
const FLAME = 'M0 0C-8 0 -11 -6 -10 -12C-9 -17 -5 -19 -4.5 -25C-1 -22 0 -18 -.5 -15C1.5 -17 2.5 -22 1 -28C8 -24 11.5 -16 10 -9C9 -3 6 0 0 0Z';
/** The cabinet and a margin for what glows in it. */
const GLOW_BOX = [-30, -30, 160, 260] as const;
const WIRES = [84, 98, 112].map((y) => `M20 ${y}${Array.from({ length: 12 }, (_, n) => `l2.5 ${n % 2 ? 9 : -9}l2.5 0`).join('')}`);
const FLAME_SIZE = [0.85, 1, 1.15];

/** Air through the furnace and ducts, and the colour it leaves with. Every piece of the cutaway draws it the same way. */
export class Airflow {
  /** Share of the fan's maximum, or a middling one when it only says that it runs. 0 when still or unknown. */
  readonly share: number;
  readonly supply: string;

  constructor(facts: FlowFacts) {
    this.share = facts.moving ? (facts.flow ?? 0.5) : 0;
    this.supply = Airflow.supply(facts);
  }

  /** What colours air that leaves the equipment in one way. */
  static supply = ({ mode, stage }: Pick<FlowFacts, 'mode' | 'stage'>): string => (mode ? `var(--${mode}-${stage ?? 0})` : 'var(--return-air)');

  /** A sheet-metal duct with air filling it. */
  duct(d: string, colour: string, width: number, share = this.share): Drawing {
    return svg`
      ${path(d, 'var(--duct-edge)', width + 3, { cut: true })}${path(d, 'var(--duct)', width, { cut: true })}
      ${share
        ? svg`${path(d, colour, width * (0.5 + share * 0.42), { cut: true, opacity: 0.92 })}
          ${[-0.17, 0.17].map((shift, n) => svg`<g transform="translate(${shift * width} ${shift * width})">
            ${drift(d, '#fff', 1.5, [18, 44 + n * 13], 26 + share * 90, 0.6)}</g>`)}`
        : svg`<g transform="translate(0 ${-width * 0.28})">${path(d, '#fff', 1, { opacity: 0.18, cut: true })}</g>`}`;
  }

  /** Air falling from a vent and fading into the room. */
  plume(x: number, y: number, height: number): Drawing {
    return Airflow.falling({ x, y, height, spread: 20, fill: 'plume', colour: this.supply, share: this.share });
  }

  /** `fill` names a gradient that goes from the air's colour to nothing. */
  static falling({ x, y, height, spread, fill, colour, share }: {
    x: number; y: number; height: number; spread: number; fill: string; colour: string; share: number;
  }): Drawing {
    if (!share) return nothing;
    return svg`<path d="M${x - 8} ${y}H${x + 8}L${x + spread} ${y + height}H${x - spread}Z" fill="url(#${fill})" opacity=${0.35 + share * 0.4} />
      ${[-5, 0, 5].map((o, n) => drift(`M${x + o} ${y + 2}Q${x + o * 1.4} ${y + height * 0.5} ${x + (o * spread) / 9} ${y + height}`,
        colour, 1.7, [12, 24 + n * 6], 18 + share * 60, 0.75))}`;
  }
}

/** The furnace cut open, in a space 100 wide and 200 tall: coil on top, then burner or electric heater, blower and filter. */
export class Furnace {
  readonly #facts: FlowFacts;
  readonly #air: Airflow;

  constructor(facts: FlowFacts, air: Airflow) {
    this.#facts = facts;
    this.#air = air;
  }

  defs(): Drawing {
    const { supply } = this.#air;
    // The air changes where it meets what heats or cools it: at the coil on top, or lower down.
    const cooling = this.#facts.mode === 'cool' || (this.#facts.heaters.get('heat_pump')?.on && ![...this.#facts.heaters].some(([kind, { on }]) => on && kind !== 'heat_pump'));
    return svg`
      <linearGradient id="steel"><stop offset="0" stop-color="var(--steel-lo)" /><stop offset=".12" stop-color="var(--steel-hi)" />
        <stop offset=".8" stop-color="var(--steel)" /><stop offset="1" stop-color="var(--steel-lo)" /></linearGradient>
      ${downward('cavity', [[0, 'var(--cavity-lo)'], [0.2, 'var(--cavity)'], [1, 'var(--cavity)']])}
      ${downward('warming', [[0, supply], [cooling ? 0.14 : 0.32, supply], [cooling ? 0.34 : 0.64, 'var(--return-air)'], [1, 'var(--return-air)']])}
      <linearGradient id="hot" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="122" y2="66">
        <stop offset="0" stop-color="#ffd25e" /><stop offset=".45" stop-color="#ff9a3c" /><stop offset="1" stop-color="#d9541a" /></linearGradient>
      ${downward('flame', [[0, '#f0571a'], [1, '#ffb52e']])}${softGradient('fire', '#ffb52e')}`;
  }

  render(): Drawing {
    const { parts, marked } = this.#facts;
    const { share } = this.#air;
    return svg`
      <rect x="-3" y="2" width="106" height="201" rx="9" fill="#000" opacity=".12" />
      <rect width="100" height="200" rx="6" fill="url(#steel)" stroke=${marked?.kind === 'fault' ? 'var(--fault-mark)' : 'none'} stroke-width="5" />
      <rect x="6.5" y="6.5" width="87" height="187" rx="3" fill="url(#cavity)" />
      ${share
        ? svg`<rect x="6.5" y="6.5" width="87" height="187" rx="3" fill="url(#warming)" opacity=${0.45 + share * 0.35} />
          ${[18, 34, 66, 82].map((x, n) => drift(`M${x} 186V8`, '#fff', 1.6, [16, 38 + n * 5], 30 + share * 90, 0.4))}`
        : nothing}
      ${parts.has('air_conditioner') || parts.has('heat_pump') ? this.#coil() : nothing}
      ${parts.has('electric_heater') ? this.#wires() : nothing}
      ${parts.has('burner') ? this.#burner() : nothing}
      ${this.#blower()}
      ${parts.has('filter') ? this.#filter() : nothing}
      <path d="M3 8V192" stroke="#fff" stroke-width="1.2" opacity=".35" />`;
  }

  /** Bent into an A over the air, with copper where the working fluid passes. */
  #coil(): Drawing {
    const warm = !!this.#facts.heaters.get('heat_pump')?.on;
    const on = this.#facts.mode === 'cool' || warm;
    return svg`
      ${on ? glow(COIL, { colour: warm ? 'warm' : 'cool', width: 26, opacity: 0.55, box: GLOW_BOX }) : nothing}
      ${path(COIL, warm ? '#c2510f' : on ? 'var(--cool-1)' : 'var(--part-lo)', 15, { cut: true })}
      ${path(COIL, warm ? '#ffd9bd' : on ? '#d8efff' : 'var(--part-hi)', 12, { cut: true, dash: '1.5 1.9' })}
      ${[0.12, 0.37, 0.62, 0.87].flatMap((t) => [22 + 28 * t, 78 - 28 * t].map((x) =>
        svg`<circle cx=${x} cy=${48 - 32 * t} r="2.4" fill="var(--copper)" stroke="#0004" stroke-width=".6" />`))}
      <rect x="11" y="54" width="78" height="3.5" rx="1.5" fill="var(--part-lo)" />`;
  }

  /** A flame under steel tubes. The gas inside them never mixes with the room air outside them. */
  #burner(): Drawing {
    const { heaters, marked } = this.#facts;
    const { on, stage } = heaters.get('burner') ?? {};
    const faulty = marked?.about === 'burner';
    return svg`
      ${on ? glow(TUBES, { colour: 'warm', width: 24, opacity: 0.75, box: GLOW_BOX }) : nothing}
      ${path(TUBES, on ? '#8f3208' : 'var(--part-lo)', 13)}
      ${path(TUBES, on ? 'url(#hot)' : 'var(--part)', 10.5)}
      <g transform="translate(0 -2.6)">${path(TUBES, '#fff', 2, { opacity: on ? 0.6 : 0.35 })}</g>
      <rect x="9" y="124" width="28" height="5" rx="2" fill="var(--part-lo)" />
      ${on ? halo('fire', 23, 113, 26, 26, 0.6) : nothing}
      <g transform="translate(23 125) scale(${on ? FLAME_SIZE[stage ?? 1]! : faulty ? 0.95 : 0.7})"><g class=${on ? 'flicker' : ''}>
        <path d=${FLAME} fill=${on ? 'url(#flame)' : faulty ? 'var(--fault-mark)' : 'var(--part-lo)'} />
        ${on ? svg`<path d=${FLAME} transform="scale(.52)" fill="#fff1b8" />` : nothing}
      </g></g>
      ${on === undefined ? this.#unsure() : nothing}`;
  }

  /** Bare wires in the air itself, more of them red the harder it works. There is no flame, and nothing to breathe or vent. */
  #wires(): Drawing {
    const { heaters, marked } = this.#facts;
    const { on, stage } = heaters.get('electric_heater') ?? {};
    const lit = on ? (stage ?? 2) + 1 : 0;
    const resting = marked?.about === 'electric_heater' ? 'var(--fault-mark)' : 'var(--part)';
    return svg`
      ${lit ? glow(WIRES.slice(-lit).join(''), { colour: 'warm', width: 18, opacity: 0.75, box: GLOW_BOX }) : nothing}
      ${WIRES.map((d, n) => {
        const hot = n >= WIRES.length - lit;
        return svg`${path(d, hot ? '#d9400e' : 'var(--part-lo)', 4.6)}${path(d, hot ? '#ffb14a' : resting, 2.2)}`;
      })}
      ${[15, 82].map((x) => svg`<rect x=${x} y="74" width="4.5" height="46" rx="1.5" fill="var(--part-hi)" stroke="var(--part-lo)" stroke-width=".8" />`)}
      ${on === undefined ? this.#unsure() : nothing}`;
  }

  /** The system heats, and nothing says whether this heater is the one. */
  #unsure(): Drawing {
    return svg`<text x="50" y="112" font-size="40" font-weight="600" text-anchor="middle" style="fill:#fff">?</text>`;
  }

  #blower(): Drawing {
    if (this.#facts.moving === undefined)
      return svg`<text x="54" y="170" font-size="40" font-weight="600" text-anchor="middle" style="fill:#fff">?</text>`;
    const { share } = this.#air;
    return svg`
      <path d="M54 130A26 26 0 1 0 80 156V130Z" fill="var(--part)" stroke="var(--part-lo)" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M54 133A23 23 0 0 0 31 156" fill="none" stroke="#fff" stroke-width="1.5" opacity=".5" stroke-linecap="round" />
      <circle cx="54" cy="156" r="20" fill="var(--cavity-lo)" />
      <g class=${share ? 'spin' : ''} style="--every:${(2.4 - share * 1.8).toFixed(2)}s">
        <circle cx="54" cy="156" r="20" fill="transparent" />
        <path d=${Array.from({ length: 16 }, (_, n) => blade(n * 22.5)).join('')} fill="none" stroke="var(--part-hi)" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="54" cy="156" r="8" fill="var(--part)" /><path d="M54 150V162M48 156H60" stroke="var(--part-lo)" stroke-width="1.5" />
        <circle cx="54" cy="156" r="2.5" fill="var(--part-lo)" />
      </g>`;
  }

  #filter(): Drawing {
    const due = this.#facts.statuses.some(({ kind, state }) => kind === 'filter' && state === 'due');
    return svg`
      <rect x="8" y="184.5" width="84" height="10" rx="1.5" fill=${due ? '#ffd873' : 'var(--part-hi)'} stroke="var(--part-lo)" />
      <path d="M10 192${Array.from({ length: 16 }, (_, n) => `l2.5 ${n % 2 ? 5 : -5}l2.5 0`).join('')}" fill="none"
        stroke=${due ? '#7a5200' : 'var(--part-lo)'} stroke-width="1.3" />`;
  }
}

/** One blade of the blower, turned round its shaft. A single path for all of them is lighter to spin than sixteen. */
function blade(degrees: number): string {
  const turn = (degrees * Math.PI) / 180;
  const at = (x: number, y: number) =>
    `${(54 + x * Math.cos(turn) - y * Math.sin(turn)).toFixed(2)} ${(156 + x * Math.sin(turn) + y * Math.cos(turn)).toFixed(2)}`;
  return `M${at(-1, -9.5)}Q${at(3.5, -13)} ${at(1, -18.5)}`;
}
