// The parts of Home Assistant's `hass` object this card uses. Only this folder may touch them.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  config: { unit_system: { temperature: string }; time_zone?: string };
  locale?: { language: string; time_format: 'language' | 'system' | '12' | '24'; time_zone?: 'local' | 'server' };
  themes?: { darkMode?: boolean };
  /** False while the browser has lost Home Assistant. */
  connected?: boolean;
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
