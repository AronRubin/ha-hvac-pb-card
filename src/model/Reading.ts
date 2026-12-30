/**
 * One value with the mark it carries (see "Known, estimated, unknown" in GLOSSARY.md).
 * Unknown never means off, closed or fine, so it has no value to misread.
 */
export type Reading<T> =
  | { mark: 'known' | 'estimated'; value: T; unit?: string; updatedAt: Date; changedAt?: Date }
  | { mark: 'unknown'; changedAt?: Date };

export const UNKNOWN = { mark: 'unknown' } as const;

/** The unit of airflow in the words people use for it. */
export const airflowUnit = (airflow: Reading<number>): string => {
  const unit = airflow.mark === 'unknown' ? undefined : airflow.unit;
  return unit === 'ft³/min' ? 'cfm' : (unit ?? '');
};

/** The value, or undefined when unknown. */
export const valueOf = <T>(reading: Reading<T>): T | undefined =>
  reading.mark === 'unknown' ? undefined : reading.value;
