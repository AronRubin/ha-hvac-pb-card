import type { EntityMoment, HomeAssistant } from './types.ts';

interface CompressedState {
  s: string;
  a?: Record<string, unknown>;
  lu: number;
}

export interface PastRequest {
  entities: string[];
  from: number;
  /** Thermostats and weather keep their readings in attributes. Leaving them out elsewhere halves the reply. */
  attributes: boolean;
}

/** What the tracked entities did before now: fetched once, then kept current from live updates. */
export class PastStates {
  #moments = new Map<string, EntityMoment[]>();

  of(entityId: string): readonly EntityMoment[] {
    return this.#moments.get(entityId) ?? [];
  }

  /** Asks Home Assistant for the history of each group of entities. */
  static async fetch(hass: HomeAssistant, requests: PastRequest[]): Promise<Map<string, EntityMoment[]>> {
    const replies = await Promise.all(
      requests
        .filter(({ entities }) => entities.length > 0)
        .map(({ entities, from, attributes }) =>
          hass.callWS<Record<string, CompressedState[]>>({
            type: 'history/history_during_period',
            start_time: new Date(from).toISOString(),
            entity_ids: entities,
            // A weather entity's temperature changes without its state changing, which Home Assistant leaves out.
            significant_changes_only: false,
            ...(!attributes && { no_attributes: true }),
          }),
        ),
    );
    return new Map(
      replies.flatMap((reply) =>
        Object.entries(reply).map(([id, rows]) => [id, rows.map(({ s, a, lu }) => ({ at: lu * 1000, state: s, attributes: a ?? {} }))] as const),
      ),
    );
  }

  replace(moments: Map<string, EntityMoment[]>): void {
    this.#moments = moments;
  }

  /** Adds the live state of each entity when it is newer than what is known. */
  follow(hass: HomeAssistant, entities: Iterable<string>): void {
    for (const id of entities) {
      const entity = hass.states[id];
      if (!entity) continue;
      const moments = this.#moments.get(id) ?? [];
      const at = Date.parse(entity.last_updated);
      if (!moments.length || at > moments.at(-1)!.at) moments.push({ at, state: entity.state, attributes: entity.attributes });
      this.#moments.set(id, moments);
    }
  }

  /** Forgets everything before a moment, except the value in force then. */
  trim(before: number): void {
    for (const [id, moments] of this.#moments) {
      const first = moments.findLastIndex(({ at }) => at <= before);
      if (first > 0) this.#moments.set(id, moments.slice(first));
    }
  }
}
