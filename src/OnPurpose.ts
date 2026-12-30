const KEY = 'hvac-card:open-on-purpose';

/**
 * Which openings the owner said are open on purpose. The mark ends by itself when the opening closes, because
 * it is tied to the moment it opened. Kept in this browser only, until the companion integration can keep it.
 */
export class OnPurpose {
  #marks: Record<string, string>;

  constructor() {
    try {
      this.#marks = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>;
    } catch {
      this.#marks = {};
    }
  }

  has = (entityId: string, openedAt: string): boolean => this.#marks[entityId] === openedAt;

  mark(entityId: string, openedAt: string): void {
    this.#marks = { ...this.#marks, [entityId]: openedAt };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.#marks));
    } catch {
      // Private windows may refuse storage. The mark then lasts until the page closes.
    }
  }
}
