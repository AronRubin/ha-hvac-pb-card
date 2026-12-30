import { UNKNOWN, type Reading } from '../model/Reading.ts';
import type { Activity, ZoneReadings } from '../model/ZoneReadings.ts';
import type { HassEntity, HomeAssistant } from './types.ts';

const ACTIVITY: Record<string, Activity | undefined> = {
  heating: 'heating',
  preheating: 'heating',
  cooling: 'cooling',
  defrosting: 'defrosting',
  drying: 'drying',
  fan: 'fan',
  idle: 'resting',
  off: 'off',
};

/**
 * The only place that reads Home Assistant. Home Assistant is changing how cards receive states,
 * so everything else in the card works from Readings and never sees an entity.
 */
export class HomeReader {
  readonly #hass: HomeAssistant;

  constructor(hass: HomeAssistant) {
    this.#hass = hass;
  }

  /** A Zone as its climate entity reports it. Activity is never worked out from the mode. */
  zone(entityId: string): ZoneReadings {
    const entity = this.#reporting(entityId);
    const action = entity?.attributes.hvac_action;
    const activity = typeof action === 'string' ? ACTIVITY[action] : undefined;
    return {
      activity: entity && activity ? { mark: 'known', value: activity, updatedAt: updatedAt(entity) } : UNKNOWN,
      temperature: this.#temperature(entity, 'current_temperature'),
      target: this.#temperature(entity, 'temperature'),
    };
  }

  /** The outdoor temperature from a weather entity. */
  outdoorTemperature(entityId: string): Reading<number> {
    return this.#temperature(this.#reporting(entityId), 'temperature');
  }

  #reporting(entityId: string): HassEntity | undefined {
    const entity = this.#hass.states[entityId];
    return entity && entity.state !== 'unavailable' && entity.state !== 'unknown' ? entity : undefined;
  }

  #temperature(entity: HassEntity | undefined, attribute: string): Reading<number> {
    const value = entity?.attributes[attribute];
    if (!entity || typeof value !== 'number') return UNKNOWN;
    const own = entity.attributes.temperature_unit;
    const unit = typeof own === 'string' ? own : this.#hass.config.unit_system.temperature;
    return { mark: 'known', value, unit, updatedAt: updatedAt(entity) };
  }
}

const updatedAt = (entity: HassEntity): Date => new Date(entity.last_updated);
