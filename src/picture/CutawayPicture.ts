import { html, nothing, svg, type TemplateResult } from 'lit';
import { icon } from '../view/icons.ts';
import { AirTreatment } from './cutaway/AirTreatment.ts';
import { CloseUp } from './cutaway/CloseUp.ts';
import { Airflow, Furnace } from './cutaway/Furnace.ts';
import { Furniture } from './cutaway/Furniture.ts';
import { HouseWindow } from './cutaway/HouseWindow.ts';
import { Outdoors } from './cutaway/Outdoors.ts';
import { OutdoorUnit } from './cutaway/OutdoorUnit.ts';
import { downward, drift, glow, path, softGradient, type Drawing } from './cutaway/strokes.ts';
import type { Labels } from '../view/Labels.ts';
import { RoomUnit, type Spot } from './cutaway/RoomUnit.ts';
import { ZoneList } from './cutaway/ZoneList.ts';
import { MOST_ROOMS, ZoneRooms } from './cutaway/ZoneRooms.ts';
import type { FlowFacts, UnitFacts } from './FlowFacts.ts';

/** Of a house of one storey. One of two is `TALLER` in all. */
const HEIGHT = 326;
const WIDTH = 440;
const GROUND = 284;
const FLOOR = 278;
const TALLER = 28;
const CEILING = 154;
const FLUID_LINE = 'M115 184H88V268H66';

export interface PictureOptions {
  /** The first read. It sits on the sky. */
  header: TemplateResult;
  /** In pixels. */
  width: number;
  labels: Labels;
  /** The equipment someone looks at up close: `FURNACE`, or the id of a unit in a room. */
  closeUp?: string | undefined;
  /** Asks to look at one, or to step back. */
  onLook: (at: string | undefined) => void;
}

/** What stands in the middle of the house, whichever system it belongs to. */
export const FURNACE = 'furnace';

/** In a house drawn as one room, clear of the words in the middle, the vents and the sofa. */
const inOneRoom = (units: readonly UnitFacts[]): Spot[] => {
  const count = { space_heater: 0, wall_unit: 0 };
  return units.map((unit): Spot => {
    const n = count[unit.kind]++;
    return unit.kind === 'space_heater' ? { unit, x: 246 - n * 26, y: FLOOR, size: 1.45, floor: FLOOR } : { unit, x: 197, y: 166 + n * 24, size: 0.9, floor: FLOOR };
  });
};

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
  /** Zones as rooms on two storeys, or as a list in one room. With one zone there is neither. */
  readonly #rooms?: ZoneRooms;
  readonly #list?: ZoneList;
  readonly #lower: number;
  readonly #height: number;
  readonly #ground: number;
  readonly #floor: number;
  readonly #windows: readonly HouseWindow[];
  readonly #units: readonly RoomUnit[];

  constructor(facts: FlowFacts, zonesAs: 'rooms' | 'list' = 'rooms') {
    this.#facts = facts;
    this.#air = new Airflow(facts);
    if (facts.zones.length > MOST_ROOMS || (facts.zones.length && zonesAs === 'list')) this.#list = new ZoneList(facts.zones, facts.units);
    else if (facts.zones.length) this.#rooms = new ZoneRooms(facts, this.#air);
    this.#units = (this.#rooms?.spots ?? inOneRoom(facts.units)).map((spot, n) => new RoomUnit(spot, n));
    this.#lower = this.#rooms ? TALLER : 0;
    this.#height = HEIGHT + this.#lower;
    this.#ground = GROUND + this.#lower;
    this.#floor = FLOOR + this.#lower;
    this.#windows = this.#rooms?.windows ?? [new HouseWindow({ open: facts.openings === 'open', poorAir: facts.outdoorAir?.level === 'poor', top: 174, height: 52 })];
    this.#outdoors = new Outdoors(facts, this.#height, this.#ground, this.#lower);
    this.#furnace = new Furnace(facts, this.#air);
    this.#unit = new OutdoorUnit(facts.outdoorUnit);
    this.#treatment = new AirTreatment(facts);
  }

  render({ header, width, labels, closeUp, onLook }: PictureOptions): TemplateResult {
    const unit = this.#units.find((one) => one.unit.id === closeUp);
    const near = unit ? CloseUp.ofUnit(unit, this.#height) : closeUp ? CloseUp.ofFurnace(this.#facts.statuses, this.#height, this.#lower) : undefined;
    const { dark, lampLit } = this.#outdoors;
    return html`<div class="scene ${dark ? 'dark-sky' : 'light-sky'} ${lampLit ? 'lamp-lit' : ''} ${near ? 'close' : ''} ${this.#rooms ? 'tall' : ''}">
      <div class="on-sky">${header}${this.#outside()}</div>
      <div class="frame">
        <svg class="picture" viewBox="0 0 440 ${this.#height}" role="img" aria-label=${this.#facts.description}>
          ${this.#defs()}
          <g class="camera" style="transform:${near?.camera ?? 'none'}">${this.#drawing(unit)}</g>
          ${near?.lines() ?? nothing}
        </svg>
        ${this.#rooms?.readings(this.#height, width, labels) ?? this.#list?.render(width, labels, near ? undefined : onLook) ?? nothing}
        ${near
          ? html`<button class="look back" @click=${() => onLook(undefined)}><span class="unseen">Back to the whole house</span><span class="hint">${icon('zoom-out', 15)}</span></button>${near.panel()}`
          : this.#looks(onLook)}
      </div>
    </div>`;
  }

  /** A magnifier on everything that can be looked at. In a list they stand in the rows. */
  #looks(onLook: PictureOptions['onLook']): TemplateResult {
    const share = (value: number, of: number) => `${((value / of) * 100).toFixed(2)}%`;
    return html`
      ${this.#facts.statuses.length ? html`<button class="look" data-look=${FURNACE} @click=${() => onLook(FURNACE)}>
        <span class="unseen">Look at the equipment up close</span><span class="hint">${icon('zoom-in', 15)}</span></button>` : nothing}
      ${this.#list ? nothing : this.#units.map(({ unit: { id, name, kind }, middle: [x, y], size: [width, height] }) => html`<button class="look unit ${kind}" data-look=${id} @click=${() => onLook(id)}
        style="left:${share(x, WIDTH)};top:${share(y, this.#height)};width:${share(width, WIDTH)};height:${share(height, this.#height)}">
        <span class="unseen">Look at ${name} up close</span><span class="hint">${icon('zoom-in', 13)}</span></button>`)}`;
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
      ${this.#outdoors.defs()}${this.#furnace.defs()}${this.#unit.defs()}${this.#treatment.defs()}${this.#rooms?.defs() ?? nothing}${this.#units.map((unit) => unit.defs())}
      ${downward('plume', [[0, supply, 0.75], [1, supply, 0]])}
      ${downward('room', [[0, 'var(--room-hi)'], [1, 'var(--room-lo)']])}
      ${downward('roof', [[0, 'var(--roof-hi)'], [1, 'var(--roof-lo)']])}
      ${softGradient('lamp', '#fff0bd')}</defs>`;
  }

  #drawing(seen: RoomUnit | undefined): Drawing {
    const { central, parts, outdoorUnit: unit } = this.#facts;
    return svg`
      ${this.#outdoors.render()}
      ${this.#heatLeaving()}
      ${this.#inside()}
      ${central ? this.#ducts() : nothing}
      ${this.#structure()}
      ${this.#rooms?.vents() ?? nothing}
      ${this.#windows.map((window) => window.render())}
      <g transform="translate(0 ${this.#lower})">
      ${parts.has('burner') ? this.#burnerPipes() : nothing}
      ${unit
        ? svg`${path(FLUID_LINE, 'var(--copper-lo)', 4.5)}${path(FLUID_LINE, unit === 'cooling' || unit === 'heating' ? '#e59a5a' : 'var(--copper)', 3)}
          <g transform="translate(12 224)">${this.#unit.render()}</g>`
        : nothing}
      ${central ? svg`<g class="only-close">${this.#treatment.render()}</g>
        <g transform="translate(107 158) scale(.6)">${this.#furnace.render()}</g>` : nothing}</g>
      ${this.#units.map((one) => (this.#list && one !== seen ? nothing : one.render()))}
      ${this.#facts.zones.length ? nothing : this.#readings()}`;
  }

  /** Heat leaving hugs the outside of the walls and roof, wider the colder it is outdoors. */
  #heatLeaving(): Drawing {
    const share = this.#facts.throughWalls;
    if (share <= 0) return nothing;
    const [ground, lower] = [this.#ground, this.#lower];
    return svg`<g class="through-walls">
      ${glow(`M91 ${ground + 4}V150H64L236 62L408 150H381V${ground + 4}`, { colour: 'warm', width: 16 + share * 34, opacity: 0.35 + share * 0.6, box: [0, 0, 440, this.#height] })}
      ${([[300, 88, 340, 52], [172, 88, 132, 52], [390, 200 + lower, 430, 178 + lower], [390, 246 + lower, 432, 232 + lower]] as const).map(([x, y, x2, y2], n) =>
        drift(`M${x} ${y}Q${(x + x2) / 2 + 6} ${(y + y2) / 2 + 5} ${x2} ${y2}`, '#ffb27a', 2.4, [14, 40], 14 + n, 0.5 + share * 0.4))}</g>`;
  }

  #inside(): Drawing {
    const { central, throughWalls: share } = this.#facts;
    const [ground, floor] = [this.#ground, this.#floor];
    const furniture = new Furniture(this.#outdoors.lampLit);
    return svg`
      <path d="M96 ${ground + 8}V142L236 66L376 142V${ground + 8}Z" fill="var(--attic)" /><path d="M104 143H368V151H104Z" fill="var(--insulation)" />
      <rect x="104" y=${CEILING} width="67" height=${floor - CEILING} fill=${central ? 'var(--closet)' : 'url(#room)'} />
      ${central ? nothing : furniture.stairs(108, floor, floor - CEILING)}
      <rect x="175" y=${CEILING} width="193" height=${floor - CEILING} fill="url(#room)" />
      <rect x="104" y=${ground} width="264" height="24" fill="var(--crawl)" />
      ${share < 0 ? glow(`M176 157H365V${floor - 2}`, { colour: 'warm', width: 18, opacity: 0.4 - share * 0.5, box: [130, 110, 280, 220 + this.#lower] }) : nothing}
      ${this.#rooms ? this.#rooms.render(furniture) : svg`${central ? svg`<g opacity=${this.#list ? 0.45 : 1}>${this.#air.plume(222, 156, 84)}${this.#air.plume(348, 156, 90)}</g>` : nothing}
        ${this.#list ? nothing : svg`${furniture.lamp(203, floor, 58)}${furniture.piece('living', 322, floor, 1.15)}`}`}`;
  }

  #ducts(): Drawing {
    const { supply } = this.#air;
    return svg`
      ${this.#rooms?.ducts(162 + this.#lower) ?? svg`${this.#air.duct('M137 162V136Q137 130 143 130H342Q348 130 348 136V154', supply, 14)}
        ${this.#air.duct('M222 132V154', supply, 14)}`}
      <g transform="translate(0 ${this.#lower})">${this.#air.duct('M236 280V290Q236 296 230 296H143Q137 296 137 290V276', 'var(--return-air)', 14)}</g>`;
  }

  /** Everything the saw went through is one dark colour. */
  #structure(): Drawing {
    const [ground, floor] = [this.#ground, this.#floor];
    // From the top of the wall to its foot, stopping for every window.
    const wall = [146, ...this.#windows.flatMap(({ hole }) => hole), ground + 28];
    const walls = Array.from({ length: wall.length / 2 }, (_, n) => `M368 ${wall[2 * n]}H378V${wall[2 * n + 1]}H368Z`).join('');
    const { central } = this.#facts;
    // Rooms have their vents drawn over the ceiling; one big room has two openings in it.
    const ceiling = !central ? 'M94 151H378V156H94Z' : this.#rooms ? 'M94 151H126V156H94ZM148 151H378V156H148Z' : 'M94 151H126V156H94ZM148 151H211V156H148ZM233 151H337V156H233ZM359 151H378V156H359Z';
    return svg`
      <path d="M58 151L236 60L414 151L407 160L236 73L65 160Z" fill="url(#roof)" />
      ${this.#outdoors.snowy ? svg`<path d="M57 151L236 60L415 151Q412 142 402 140L244 58Q236 53 228 58L70 140Q60 142 57 151Z" fill="#fff" />` : nothing}
      <path fill="var(--cut)" d="M94 146H104V${ground + 28}H94Z${walls}M171 154H175V${floor}H171Z" />
      <path fill="var(--cut)" d="${ceiling}${central ? `M94 ${floor}H126V${ground}H94ZM148 ${floor}H225V${ground}H148ZM247 ${floor}H378V${ground}H247Z` : `M94 ${floor}H378V${ground}H94Z`}M94 ${ground + 22}H378V${ground + 29}H94Z" />
      ${central ? svg`<path d="M226 ${floor + 3}H246${this.#rooms ? '' : 'M212 154H232M338 154H358'}" stroke="var(--steel-hi)" stroke-width="3" stroke-dasharray="2.5 2" />` : nothing}`;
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
