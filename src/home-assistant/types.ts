// The parts of Home Assistant's `hass` object this card uses. Only this folder may touch them.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

/** What Home Assistant knows about an entity apart from its state. */
export interface EntityEntry {
  entity_id: string;
  name?: string;
  device_id?: string;
  area_id?: string;
  /** The integration it comes from, and that integration's own name for it. Neither changes when the owner renames it. */
  platform?: string;
  translation_key?: string;
  hidden?: boolean;
  entity_category?: 'config' | 'diagnostic';
}

export interface DeviceEntry {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
  area_id?: string | null;
  manufacturer?: string | null;
  /** The device it reports through, such as the thermostat a room sensor belongs to. */
  via_device_id?: string | null;
}

export interface AreaEntry {
  area_id: string;
  name: string;
  /** The sensors the owner chose to stand for the area. */
  temperature_entity_id?: string | null;
  humidity_entity_id?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  entities?: Record<string, EntityEntry | undefined>;
  devices?: Record<string, DeviceEntry | undefined>;
  areas?: Record<string, AreaEntry | undefined>;
  config: { unit_system: { temperature: string; length?: string }; time_zone?: string };
  locale?: { language: string; time_format: 'language' | 'system' | '12' | '24'; time_zone?: 'local' | 'server' };
  themes?: { darkMode?: boolean };
  /** False while the browser has lost Home Assistant. */
  connected?: boolean;
  /** A state in words, with its unit, the way Home Assistant shows it elsewhere. */
  formatEntityState?(entity: HassEntity): string;
  callWS<T>(message: { type: string; [key: string]: unknown }): Promise<T>;
  connection: {
    subscribeMessage<T>(
      callback: (message: T) => void,
      message: { type: string; [key: string]: unknown },
    ): Promise<() => Promise<void>>;
  };
}

/** One entity at one moment, live or from history. */
export interface EntityMoment {
  /** Last updated, in milliseconds. */
  at: number;
  state: string;
  attributes: Record<string, unknown>;
}
