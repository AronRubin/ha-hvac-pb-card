import type { SystemReadings } from '../model/House.ts';
import type { ZoneReadings } from '../model/ZoneReadings.ts';

/** Widths of letters as a share of their size, in the font Home Assistant uses. */
const WIDTHS: [RegExp, number][] = [[/[iljI.,:'’ |]/, 0.27], [/[tfr()°]/, 0.37], [/[mwMW@]/, 0.88], [/[\p{Lu}+]/u, 0.66]];
const OTHERS = 0.565;

/** About how wide a text is, for a drawing, which can't cut a text short by itself. */
export const widthOf = (text: string, size: number): number =>
  [...text].reduce((sum, letter) => sum + (WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? OTHERS), 0) * size;

/**
 * The names of zones and systems as they fit where they are written: in full, or else as their abbreviation. It
 * remembers which zones it shortened, so that the card can say once what those letters stand for.
 */
export class Labels {
  readonly #shortened = new Set<string>();

  zone({ id, name, short }: Pick<ZoneReadings, 'id' | 'name' | 'short'>, room: number, size: number): string {
    if (!short || widthOf(name, size) <= room) return name;
    this.#shortened.add(id);
    return short;
  }

  /** Several zones, all in full or all short. */
  zones(zones: readonly ZoneReadings[], room: number, size: number): string {
    const full = zones.map(({ name }) => name).join(', ');
    if (widthOf(full, size) <= room) return full;
    for (const { id, short } of zones) if (short) this.#shortened.add(id);
    return zones.map(({ short, name }) => short ?? name).join(', ');
  }

  /** One that goes by its zones is shortened to theirs. */
  system({ name, short, zones }: SystemReadings, room: number, size: number): string {
    if (widthOf(name, size) <= room) return name;
    if (!short) return this.zones(zones, 0, size);
    if (zones.length === 1) this.#shortened.add(zones[0]!.id);
    return short;
  }

  /** Whether a zone's abbreviation stands somewhere on the card. */
  isShortened(zone: string): boolean {
    return this.#shortened.has(zone);
  }
}
