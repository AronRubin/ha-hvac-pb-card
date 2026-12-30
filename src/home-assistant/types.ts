// The parts of Home Assistant's `hass` object this card uses. Only HomeReader may touch them.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  config: { unit_system: { temperature: string } };
  callWS<T>(message: { type: string; [key: string]: unknown }): Promise<T>;
  connection: {
    subscribeMessage<T>(
      callback: (message: T) => void,
      message: { type: string; [key: string]: unknown },
    ): Promise<() => Promise<void>>;
  };
}
