/**
 * One value with the mark it carries (see "Known, estimated, unknown" in GLOSSARY.md).
 * Unknown never means off, closed or fine, so it has no value to misread.
 */
export type Reading<T> =
  | { mark: 'known' | 'estimated'; value: T; unit?: string; updatedAt: Date }
  | { mark: 'unknown' };

export const UNKNOWN = { mark: 'unknown' } as const;
