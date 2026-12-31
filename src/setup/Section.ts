import type { TemplateResult } from 'lit';
import type { HomeSearch } from '../home-assistant/HomeSearch.ts';
import type { IconName } from '../view/icons.ts';
import type { Draft } from './Draft.ts';
import type { Fields } from './Fields.ts';

/** What every section of the dialog works with. */
export interface Setup {
  draft: Draft;
  search: HomeSearch;
  fields: Fields;
  imperial: boolean;
  change: (draft: Draft) => void;
}

/** One closed section of the dialog. */
export interface Section {
  icon: IconName;
  name: string;
  /** What is set, in one line, so that the section need not be opened to check it. */
  summary: string;
  /** Set when something in it needs a look. */
  attention: boolean;
  render(): TemplateResult;
}

/** Every thermostat with its name, for a question that only matters when there are several. */
export const zonesIn = ({ draft, search }: Setup): [entity: string, name: string][] =>
  draft.house.systems.flatMap(({ zones }) => zones.map(({ entity, name }): [string, string] => [entity, name ?? search.nameOf(entity)]));

/** "Burner, filter and 3 more". */
export const inShort = (names: readonly string[], most = 3): string => {
  if (names.length <= most) return names.join(', ');
  return `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} more`;
};

export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
