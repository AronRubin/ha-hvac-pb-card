import type { HouseDescription, HvacCardConfig } from '../HvacCardConfig.ts';

export type Path = readonly (string | number)[];
type Node = Record<string | number, unknown>;

/**
 * The settings while someone edits them. Every edit gives a new draft and leaves alone all that it does not name, so
 * settings this version does not know survive. Home Assistant hands over frozen settings, so nothing is changed in place.
 */
export class Draft {
  readonly config: HvacCardConfig;

  constructor(config: HvacCardConfig) {
    this.config = config;
  }

  get house(): HouseDescription {
    return this.config.house;
  }

  /** Sets one value. Nothing, an empty text and an empty list all take the setting away. */
  set(path: Path, value: unknown): Draft {
    const empty = value === undefined || value === '' || (Array.isArray(value) && value.length === 0 && path.at(-1) !== 'systems');
    return new Draft(change(this.config, path, () => (empty ? undefined : value)) as HvacCardConfig);
  }

  /** Adds to the end of a list, which starts with this item when there was none. */
  add(path: Path, item: unknown): Draft {
    return new Draft(change(this.config, path, (list) => [...((list as unknown[] | undefined) ?? []), item]) as HvacCardConfig);
  }

  /** Takes one item out of a list, and the list with it when it was the last. */
  remove(path: Path, index: number): Draft {
    let left: unknown = this.config;
    for (const key of path) left = (left as Node)[key];
    return this.set(path, (left as unknown[]).filter((_, n) => n !== index));
  }
}

function change(node: unknown, [key, ...rest]: Path, to: (value: unknown) => unknown): unknown {
  if (key === undefined) return to(node);
  const copy: Node = Array.isArray(node) ? ([...node] as unknown as Node) : { ...(node as Node | undefined) };
  const value = change(copy[key], rest, to);
  if (value === undefined) delete copy[key];
  else copy[key] = value;
  return copy;
}
