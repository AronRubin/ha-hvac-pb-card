import { describe, expect, it } from 'vitest';
import { FirstRead } from '../../src/FirstRead.ts';
import { UNKNOWN, type Reading } from '../../src/model/Reading.ts';

const known = <T>(value: T): Reading<T> => ({ mark: 'known', value, updatedAt: new Date(0) });

describe('FirstRead', () => {
  it('says what the system is doing and the temperatures', () => {
    const read = new FirstRead({ activity: known('heating'), temperature: known(68), target: known(69) }, known(-4.4));
    expect(read.headline).toBe('Heating');
    expect(read.sentence).toBe('The house is at 68°, the target is 69°, it is −4° outside.');
  });

  it('never presents silence as rest', () => {
    const read = new FirstRead({ activity: UNKNOWN, temperature: UNKNOWN, target: UNKNOWN }, known(36));
    expect(read.headline).toBe('No word from the thermostat');
    expect(read.sentence).toBe('It is 36° outside.');
  });

  it('leaves the sentence out when nothing is known', () => {
    expect(new FirstRead({ activity: UNKNOWN, temperature: UNKNOWN, target: UNKNOWN }, UNKNOWN).sentence).toBe('');
  });
});
