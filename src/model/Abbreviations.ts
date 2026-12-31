/** Owners may enter up to this many characters. More would not fit where a name doesn't. */
export const LONGEST = 4;

interface Named {
  name: string;
  /** The owner's own, which is never changed. */
  abbreviation?: string | undefined;
}

export interface NamedSystem {
  name?: string | undefined;
  abbreviation?: string | undefined;
  zones: readonly Named[];
}

interface Saved {
  name?: string;
  abbreviation?: string;
  zones: readonly { entity: string; name?: string; abbreviation?: string }[];
}

/** Words that say nothing about which room it is. */
const SMALL = new Set(['the', 'a', 'an', 'of', 'over', 'and', 'in', 'on', 'at', 'to', 'by', 'for', 'with', 'der', 'die', 'das', 'und', 'im', 'über', 'la', 'le', 'les', 'el', 'los', 'de', 'du', 'des', 'et', 'y']);
const isNumber = (word: string) => /^\p{N}+$/u.test(word);

/**
 * A short code for every zone and system, unlike any other in the house, for where a name does not fit: LR for the
 * living room, B1 for bedroom 1. A system of one zone goes by its zone's, and one without a name of its own has none.
 */
export class Abbreviations {
  readonly #items: readonly (Named & { n: number; z?: number })[];
  readonly #codes: readonly string[];

  constructor(systems: readonly NamedSystem[]) {
    this.#items = systems.flatMap(({ name, abbreviation, zones }, n) => [
      ...zones.map((zone, z) => ({ ...zone, n, z })),
      ...(zones.length > 1 && (name || abbreviation) ? [{ name: name ?? '', abbreviation, n }] : []),
    ]);
    this.#codes = codesFor(this.#items);
  }

  /** From the settings, where a zone without a name goes by its thermostat's. */
  static for(systems: readonly Saved[], nameOf: (entity: string) => string): Abbreviations {
    const own = (abbreviation: string | undefined) => (abbreviation === undefined ? undefined : String(abbreviation));
    return new Abbreviations(systems.map(({ name, abbreviation, zones }) => ({
      name, abbreviation: own(abbreviation), zones: zones.map((zone) => ({ name: zone.name ?? nameOf(zone.entity), abbreviation: own(zone.abbreviation) })),
    })));
  }

  ofZone(n: number, z: number): string {
    return this.#codes[this.#at(n, z)]!;
  }

  ofSystem(n: number): string | undefined {
    const own = this.#at(n);
    if (own >= 0) return this.#codes[own];
    return this.#items.filter((item) => item.n === n).length === 1 ? this.ofZone(n, 0) : undefined;
  }

  /** What it is called while the owner enters nothing. Without a zone, for the system. */
  suggestion(n: number, z?: number): string | undefined {
    const at = this.#at(n, z);
    return at < 0 ? undefined : codesFor(this.#items.map((item, i) => (i === at ? { name: item.name } : item)))[at];
  }

  /** The name of another one the owner gave the same code. */
  sameAs(n: number, z?: number): string | undefined {
    const at = this.#at(n, z);
    return at < 0 ? undefined : this.#items.find((_, i) => i !== at && key(this.#codes[i]!) === key(this.#codes[at]!))?.name;
  }

  #at(n: number, z?: number): number {
    return this.#items.findIndex((item) => item.n === n && item.z === z);
  }
}

const key = (code: string) => code.toLocaleUpperCase();

/** Those that would be alike all grow a letter, because "B" beside "BA" still leaves one guessing which B it is. */
function codesFor(items: readonly Named[]): string[] {
  const choices = items.map(({ name, abbreviation }) => (abbreviation ? [abbreviation] : choicesFor(name)));
  const at = items.map(() => 0);
  const code = (n: number) => choices[n]![at[n]!]!;
  const alike = (n: number) => items.some((_, other) => other !== n && key(code(other)) === key(code(n)));
  for (;;) {
    const growing = items.flatMap((_, n) => (at[n]! < choices[n]!.length - 1 && alike(n) ? [n] : []));
    if (!growing.length) break;
    for (const n of growing) at[n]!++;
  }
  const settled = items.map(({ abbreviation }, n) => Boolean(abbreviation) || !alike(n));
  const taken = new Set(items.flatMap((_, n) => (settled[n] ? [key(code(n))] : [])));
  return items.map((_, n) => {
    if (settled[n]) return code(n);
    for (let count = 1; ; count++) {
      const next = `${choices[n]![0]!.slice(0, LONGEST - String(count).length)}${count}`;
      if (taken.has(key(next))) continue;
      taken.add(key(next));
      return next;
    }
  });
}

/** From the shortest on: its initials, then more letters of its first word. A number in the name always stays. */
function choicesFor(name: string): string[] {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const telling = words.filter((word) => !SMALL.has(word.toLowerCase()));
  const used = telling.length ? telling : words;
  const number = used.filter(isNumber).join('').slice(0, 2);
  const [first, ...others] = used.filter((word) => !isNumber(word));
  if (first === undefined) return [number || '?'];
  const start = (word: string, letters: number) => [...word].slice(0, letters).join('').toLocaleUpperCase();
  const last = others.length ? start(others.at(-1)!, 1) : '';
  return [[first, ...others].slice(0, 3).map((word) => start(word, 1)).join(''), `${start(first, 2)}${last}`, `${start(first, 3)}${last}`]
    .map((letters) => letters.slice(0, LONGEST - number.length) + number);
}
