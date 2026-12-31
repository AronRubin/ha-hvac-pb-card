/**
 * Assumed values (see GLOSSARY.md): what is used where the owner entered nothing. Round figures from general knowledge,
 * not from a source, so each is marked as assumed wherever it shows, and no improvement may rest on one.
 */
export const TYPICAL = {
  /** Effort of a source that runs without giving a number, by how many speeds it has. */
  effort: { one: 1, two: 0.65, many: 0.4 },
  /** The most a home's fan moves, by unit. */
  airflow: { 'ft³/min': 1200, 'm³/h': 2000, 'm³/min': 34, 'L/s': 570, 'L/min': 34000, '%': 100 } as Record<string, number | undefined>,
  house: {
    feet: { area: 2000, height: 8 },
    metres: { area: 120, height: 2.5 },
  },
} as const;

export const CUBIC_FOOT = 0.0283168;

export interface Volume {
  /** In m³. */
  value: number;
  /** True when any part of it was not entered by the owner. */
  assumed: boolean;
}

/** The house's volume from what the owner entered: the volume itself, or floor area times ceiling height. */
export function volumeOf({ volume, floor_area: area, ceiling_height: height }: { volume?: number; floor_area?: number; ceiling_height?: number }, unit: 'feet' | 'metres'): Volume {
  const typical = TYPICAL.house[unit];
  const cubic = unit === 'feet' ? CUBIC_FOOT : 1;
  if (volume) return { value: volume * cubic, assumed: false };
  return { value: (area ?? typical.area) * (height ?? typical.height) * cubic, assumed: area === undefined || height === undefined };
}
