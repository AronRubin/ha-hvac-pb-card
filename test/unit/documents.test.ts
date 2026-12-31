import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { STARTS, toQuery } from '../../demo/builder/Blueprint.ts';
import { parseConfig } from '../../src/HvacCardConfig.ts';

const readme = readFileSync('README.md', 'utf8');
const settings = readFileSync('docs/settings.md', 'utf8');
const LINK = /\]\((?!https?:|#)([^)#]+)(#[^)]*)?\)/g;

describe('the documents', () => {
  it.each([['README.md', readme], ['docs/settings.md', settings]])('%s has only settings that the card accepts', (_, text) => {
    const examples = [...text.matchAll(/```yaml\n([\s\S]*?)```/g)].map(([, yaml]) => yaml!);
    expect(examples.length).toBeGreaterThan(0);
    for (const yaml of examples) expect(() => parseConfig(parse(yaml))).not.toThrow();
  });

  it('describe every setting there is', () => {
    const [described] = readFileSync('src/HvacCardConfig.ts', 'utf8').split('/** The shape this card writes');
    const names = [...described!.matchAll(/^ {2}(\w+)\??:/gm)].map(([, name]) => name!);
    expect(names.length).toBeGreaterThan(30);
    for (const name of new Set(names)) expect(settings).toContain(`\`${name}\``);
  });

  it('link only to files that exist', () => {
    for (const [, path] of readme.matchAll(LINK)) expect(existsSync(path!), path).toBe(true);
    for (const [, path] of settings.matchAll(LINK)) expect(existsSync(`docs/${path}`), path).toBe(true);
  });

  // It completes only Markdown links, and spoils a line that has complete ones as well.
  it('keep the README whole in the Marketplace', () => {
    for (const line of readme.split('\n')) if ([...line.matchAll(LINK)].length) expect(line).not.toContain('://');
    for (const [, address] of readme.matchAll(/(?:src|srcset|href)="([^"]*)"/g)) {
      expect(address).toMatch(/^https:/);
      const own = /\/ha-hvac-pb-card\/main\/(.*)$/.exec(address!);
      if (own) expect(existsSync(own[1]!), address).toBe(true);
    }
  });

  it('open the houses that the demo starts from', () => {
    const opened = [...readme.matchAll(/github\.io\/ha-hvac-pb-card\/\?([^)]*)\)/g)].map(([, query]) => query);
    expect(opened).toEqual(STARTS.map(({ blueprint }) => toQuery(blueprint)));
  });
});
