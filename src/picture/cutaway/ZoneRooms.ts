import { html, nothing, svg, type TemplateResult } from 'lit';
import type { FlowFacts, UnitFacts, ZoneFacts } from '../FlowFacts.ts';
import { Airflow } from './Furnace.ts';
import type { Furniture } from './Furniture.ts';
import type { Labels } from '../../view/Labels.ts';
import { HouseWindow } from './HouseWindow.ts';
import type { Spot } from './RoomUnit.ts';
import { downward, type Drawing } from './strokes.ts';

/** More zones than this are a list, because their rooms would be too small to read. */
export const MOST_ROOMS = 4;

const WIDTH = 440;
/** Above and below the slab between the two storeys. */
const STOREYS = { upper: [154, 222], lower: [236, 306] } as const;
const [LEFT, MIDDLE, RIGHT] = [175, [280, 285], 368] as const;
/** The duct to the lower storey comes down here, in front of the rooms on the left above it. */
const RISER = 186;
const CLEAR_OF_RISER = 197;
/** Where a heater stands in a room as wide as the house, between the words and the furniture. */
const BESIDE_WORDS = 280;

interface Place {
  zone: ZoneFacts;
  storey: 'upper' | 'lower';
  left: number;
  right: number;
  /** Where the words start. */
  text: number;
  vent: number;
  /** The equipment that stands in it. */
  units: readonly UnitFacts[];
}

/** Each zone as a room of a house with two storeys. Which storey is what the owner said or the name suggests; the rest is only room for it. */
export class ZoneRooms {
  readonly #facts: FlowFacts;
  readonly #air: Airflow;
  readonly #places: readonly Place[];
  /** Those in the right wall, which are cut through. */
  readonly windows: readonly HouseWindow[];

  constructor(facts: FlowFacts, air: Airflow) {
    this.#facts = facts;
    this.#air = air;
    const upper = upstairs(facts.zones);
    this.#places = (['upper', 'lower'] as const).flatMap((storey) => placesOn(storey, facts.zones.filter((zone) => upper.has(zone) === (storey === 'upper')), facts));
    // With one open and nobody to say where, any window drawn would be a claim.
    this.windows = facts.openSomewhere ? [] : this.#places.filter(({ right }) => right === RIGHT).map(({ zone, storey }) =>
      new HouseWindow({ open: zone.window === 'open', poorAir: this.#poorAir, top: STOREYS[storey][0] + 20, height: 43 }));
  }

  get #poorAir(): boolean {
    return this.#facts.outdoorAir?.level === 'poor';
  }

  defs(): Drawing {
    return svg`${this.#places.map(({ zone: { air } }, n) => (air ? downward(`plume-${n}`, [[0, Airflow.supply(air), 0.75], [1, Airflow.supply(air), 0]]) : nothing))}`;
  }

  /** The rooms and what is in them. */
  render(furniture: Furniture): Drawing {
    return svg`${this.#places.map(({ zone, storey, left, right, vent, units }, n) => {
      const [top, floor] = STOREYS[storey];
      const alone = this.#alone(storey);
      // It moves over for a heater on the floor.
      const middle = (left + right) / 2 + (units.some(({ kind }) => kind === 'space_heater') ? 11 : 4);
      const open = !this.#facts.openSomewhere && zone.window === 'open' && right !== RIGHT;
      return svg`
        ${zone.gap ? svg`<rect x=${left} y=${top} width=${right - left} height=${floor - top} fill=${zone.gap.cold ? '#bcd9f2' : '#f7bd98'} opacity=".88" />` : nothing}
        ${open ? nothing : furniture.piece(zone.kind, alone ? right - 48 : middle, floor, alone ? 0.95 : 0.8)}
        ${zone.air && !isUnits(zone, units) ? Airflow.falling({ x: vent, y: top + 2, height: floor - top - 14, spread: 14, fill: `plume-${n}`, colour: Airflow.supply(zone.air), share: zone.air.share }) : nothing}
        ${open ? HouseWindow.inBackWall(right - 34, floor - 22, this.#poorAir) : nothing}`;
    })}
      <path d="M171 222H368V236H171Z" fill="var(--cut)" />
      ${(['upper', 'lower'] as const).map((storey) => (this.#alone(storey) ? nothing
        : svg`<path d="M${MIDDLE[0]} ${STOREYS[storey][0]}H${MIDDLE[1]}V${STOREYS[storey][1]}H${MIDDLE[0]}Z" fill="var(--cut)" />`))}`;
  }

  /** All the ducts, and over them the air, only as far as the zones that get some. */
  ducts(furnaceTop: number): Drawing {
    const served = this.#places.filter(({ zone }) => zone.served);
    const draw = (places: readonly Place[], share: number) =>
      this.#pipes(places, furnaceTop).map(([d, width]) => this.#air.duct(d, this.#air.supply, width, share));
    return svg`${draw(served, 0)}${this.#air.share ? draw(served.filter(({ zone }) => zone.air), this.#air.share) : nothing}`;
  }

  /** Drawn over the slab and the ceiling. */
  vents(): Drawing {
    return svg`${this.#places.map(({ zone, storey, vent, units }) => isUnits(zone, units) ? nothing :
      svg`<rect x=${vent - 10} y=${storey === 'upper' ? 151.5 : 233} width="20" height="4" rx="1" fill=${zone.air ? Airflow.supply(zone.air) : 'var(--part)'} />`)}`;
  }

  /** Clear of the words: a heater on the floor, beside or under them, and a unit on the wall beside them or just below. */
  get spots(): Spot[] {
    return this.#places.flatMap(({ storey, left, right, text, units }) => {
      const [top, floor] = STOREYS[storey];
      const wide = this.#alone(storey);
      const count = { space_heater: 0, wall_unit: 0 };
      return units.map((unit): Spot => {
        const n = count[unit.kind]++;
        if (unit.kind === 'space_heater') return { unit, x: wide ? BESIDE_WORDS - n * 22 : text + 13 + n * 20, y: floor, size: 0.95, floor };
        const beside = wide || left === LEFT;
        return { unit, x: (wide ? right - 66 : right - (beside ? 17 : 32)) - n * 34, y: top + (beside ? 6 : 38), size: wide ? 0.95 : 0.7, floor };
      });
    });
  }

  /** Real text, so that it stays readable when the picture is small. `width` is the picture's, in pixels. */
  readings(height: number, width: number, labels: Labels): TemplateResult {
    const across = (x: number) => `${((x / WIDTH) * 100).toFixed(2)}%`;
    return html`<div class="zones" aria-hidden="true">${this.#places.map(({ zone, storey, left, right, text, units }) => {
      const [top] = STOREYS[storey];
      const heaters = units.filter(({ kind }) => kind === 'space_heater').length;
      const end = this.#alone(storey) && heaters ? BESIDE_WORDS + 12 - heaters * 22 : right - (right === RIGHT ? 14 : 2);
      return html`<p class=${left === LEFT && right === RIGHT ? 'wide' : ''} style="left:${across(text + 5)};width:${across(end - text - 5)};top:${((top + 3) / height * 100).toFixed(2)}%">
        <b>${zone.indoors ?? '?'}${zone.gap ? html`<i class=${zone.gap.cold ? 'cold' : 'warm'}>${zone.gap.text}</i>` : nothing}</b><span>${labels.zone(zone, ((end - text - 5) / WIDTH) * width, Math.max(12.5, width * 0.029))}</span></p>`;
    })}</div>`;
  }

  #alone(storey: Place['storey']): boolean {
    return this.#places.filter((place) => place.storey === storey).length < 2;
  }

  #pipes(places: readonly Place[], furnaceTop: number): [d: string, width: number][] {
    const upper = places.filter(({ storey }) => storey === 'upper').toSorted((a, b) => b.vent - a.vent);
    const lower = places.filter(({ storey }) => storey === 'lower').toSorted((a, b) => b.vent - a.vent);
    if (!upper.length && !lower.length) return [];
    const trunk = `M137 ${furnaceTop}V136Q137 130 143 130`;
    const [far, ...others] = upper;
    return [
      ...others.map(({ vent }): [string, number] => [`M${vent} 132V154`, 12]),
      [far ? `${trunk}H${far.vent - 6}Q${far.vent} 130 ${far.vent} 136V154` : `${trunk}H${RISER + 4.5}`, 14],
      ...(lower.length ? [[`M${RISER} 132V223Q${RISER} 229 ${RISER + 6} 229H${lower[0]!.vent + 6}`, 9] as [string, number]] : []),
    ];
  }
}

/** Whether the zone is that of a unit in it, so that no air comes from the ceiling. */
const isUnits = ({ id }: ZoneFacts, units: readonly UnitFacts[]) => units.some((unit) => unit.id === id);

/** Which zones go upstairs: as many as fit, the ones that belong there first, and of those that could be anywhere the last. */
function upstairs(zones: readonly ZoneFacts[]): ReadonlySet<ZoneFacts> {
  const belong = zones.filter(({ floor }) => floor === 'upper').length;
  const room = zones.length === 3 ? Math.max(1, Math.min(2, belong)) : Math.floor(zones.length / 2);
  const rank = ({ floor }: ZoneFacts) => (floor === 'upper' ? 0 : floor ? 2 : 1);
  return new Set(zones.toReversed().sort((a, b) => rank(a) - rank(b)).slice(0, room));
}

/** Of two on a storey, one with a window goes to the right, where the outer wall is. */
function placesOn(storey: Place['storey'], zones: readonly ZoneFacts[], { units: all, central }: FlowFacts): Place[] {
  const units = ({ id }: ZoneFacts) => all.filter(({ zone }) => zone === id);
  const window = ({ window: one }: ZoneFacts) => ['none', 'closed', 'open'].indexOf(one);
  const text = (left: number) => (left === LEFT && storey === 'upper' && central ? CLEAR_OF_RISER : left);
  if (zones.length === 1) return [{ zone: zones[0]!, storey, left: LEFT, right: RIGHT, text: text(LEFT), vent: 330, units: units(zones[0]!) }];
  return zones.toSorted((a, b) => window(a) - window(b)).map((zone, n) => {
    const [left, right] = n ? [MIDDLE[1], RIGHT] : [LEFT, MIDDLE[0]];
    return { zone, storey, left, right, text: text(left), vent: (text(left) + right) / 2 + 16, units: units(zone) };
  });
}
