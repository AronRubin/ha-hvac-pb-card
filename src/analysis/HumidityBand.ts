/**
 * The most humidity a house holds without water collecting on its windows, by the coldest hour ahead in °F.
 * From the Center for Energy and Environment, Minnesota (2026), each row placed at its middle and read smoothly
 * between rows. Advice for ordinary windows, not a health limit. Above freezing it rises to the usual 50%.
 */
const COLD_LIMITS = [[-25, 15], [-15, 20], [-5, 25], [5, 30], [15, 35], [30, 40], [50, 50]] as const;

export type Dampness = 'good' | 'dry' | 'a little damp' | 'damp' | 'high for the cold';

/** The humidity that suits the house now: 30 to 50%, less when severe cold is coming. */
export class HumidityBand {
  readonly low: number;
  readonly high: number;

  /** @param coldest the coldest hour ahead, or undefined when there is no forecast. */
  constructor(coldest: number | undefined, unit: '°F' | '°C') {
    this.high = coldest === undefined ? 50 : limitAt(unit === '°C' ? coldest * 1.8 + 32 : coldest);
    this.low = Math.min(30, this.high - 10);
  }

  judge(humidity: number): Dampness {
    if (humidity > 60) return 'damp';
    if (humidity > this.high + 1) return this.high < 49 ? 'high for the cold' : 'a little damp';
    return humidity < this.low ? 'dry' : 'good';
  }
}

function limitAt(fahrenheit: number): number {
  const after = COLD_LIMITS.findIndex(([temperature]) => temperature >= fahrenheit);
  if (after === -1) return COLD_LIMITS.at(-1)![1];
  if (after === 0) return COLD_LIMITS[0][1];
  const [t0, h0] = COLD_LIMITS[after - 1]!;
  const [t1, h1] = COLD_LIMITS[after]!;
  return h0 + ((h1 - h0) * (fahrenheit - t0)) / (t1 - t0);
}
