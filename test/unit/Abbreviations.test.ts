import { describe, expect, it } from 'vitest';
import { Abbreviations } from '../../src/model/Abbreviations.ts';
import { Labels, widthOf } from '../../src/view/Labels.ts';

const of = (...names: (string | [name: string, own: string])[]) => {
  const zones = names.map((name) => (typeof name === 'string' ? { name } : { name: name[0], abbreviation: name[1] }));
  const all = new Abbreviations([{ zones }]);
  return zones.map((_, z) => all.ofZone(0, z));
};

describe('Abbreviations', () => {
  it.each([
    [['Living room', 'Kitchen', 'Study'], ['LR', 'K', 'S']],
    [['Bedroom 1', 'Bedroom 2', '2nd floor'], ['B1', 'B2', '2F']],
    [['Guest room over the garage'], ['GRG']],
    [['Küche', 'Öl im Keller', 'Спальня'], ['K', 'ÖK', 'С']],
    [['The', '12', '…'], ['T', '12', '?']],
  ])('takes the first letters of %j', (names, expected) => expect(of(...names)).toEqual(expected));

  it('lets all of those that would be alike grow, and numbers the ones that stay alike', () => {
    expect(of('Bedrooms', 'Basement')).toEqual(['BE', 'BA']);
    expect(of('Living room', 'Laundry room')).toEqual(['LIR', 'LAR']);
    expect(of('Bedroom', 'Bedroom', 'Kitchen')).toEqual(['B1', 'B2', 'K']);
  });

  it('is never the same twice, whatever the names', () => {
    const names = ['Bed', 'Bed', 'Bed 1', 'B 1', 'Bedroom 1', 'Bath', 'bed', '', '', 'Bed 12345', ...Array.from({ length: 30 }, () => 'Room')];
    const codes = of(...names);
    expect(new Set(codes.map((code) => code.toUpperCase())).size).toBe(names.length);
    expect(Math.max(...codes.map((code) => code.length))).toBeLessThanOrEqual(4);
  });

  it('keeps the owner’s own, and makes way for it', () => {
    expect(of(['Den', 'LR'], 'Living room')).toEqual(['LR', 'LIR']);
    const all = new Abbreviations([{ zones: [{ name: 'Den', abbreviation: 'x' }, { name: 'Loft', abbreviation: 'X' }, { name: 'Hall' }] }]);
    expect([all.ofZone(0, 0), all.sameAs(0, 0), all.sameAs(0, 2), all.suggestion(0, 0)]).toEqual(['x', 'Loft', undefined, 'D']);
  });

  it('calls a system by its one zone or its own name, and otherwise not at all', () => {
    const [a, b, c] = [{ name: 'Attic' }, { name: 'Bath' }, { name: 'Cellar' }];
    const all = new Abbreviations([{ zones: [a] }, { name: 'Main furnace', zones: [b, c] }, { zones: [{ name: 'Den' }, { name: 'Edge' }] }]);
    expect([0, 1, 2].map((n) => all.ofSystem(n))).toEqual(['A', 'MF', undefined]);
  });
});

describe('Labels', () => {
  const zone = { id: 'climate.a', name: 'Living room', short: 'LR' };

  it('shortens only what does not fit, and remembers it', () => {
    const labels = new Labels();
    expect(labels.zone(zone, widthOf(zone.name, 14) + 1, 14)).toBe('Living room');
    expect(labels.isShortened(zone.id)).toBe(false);
    expect(labels.zone(zone, 40, 14)).toBe('LR');
    expect(labels.isShortened(zone.id)).toBe(true);
  });
});
