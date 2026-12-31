import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { ROOM_SENSORS, type RoomReading } from '../home-assistant/HomeSearch.ts';
import { sensorsOf, type RoomConfig } from '../HvacCardConfig.ts';
import { icon } from '../view/icons.ts';
import { ANYTHING } from './HeatingSection.ts';
import type { RoomKind } from '../model/RoomKind.ts';
import { count, inShort, zonesIn, type Section, type Setup } from './Section.ts';

const READINGS: [RoomReading, label: string][] = [['temperature', 'Temperature'], ['humidity', 'Humidity'], ['particles', 'Fine particles (PM2.5)'], ['co2', 'CO₂']];
const TOGETHER: Partial<Record<RoomReading, string>> = { temperature: 'Several are averaged.', humidity: 'Several are averaged.', particles: 'Of several, the highest counts.', co2: 'Of several, the highest counts.' };

const KINDS: [RoomKind | '', words: string][] = [
  ['', 'By its name'], ['living', 'Living room'], ['bedroom', 'Bedroom'], ['study', 'Study'], ['kitchen', 'Kitchen or dining room'], ['other', 'Something else'],
];

const sensorsIn = (room: RoomConfig) => READINGS.flatMap(([reading]) => sensorsOf(room[reading]));

/** The rooms with sensors of their own, copied from the home's areas. */
export class RoomsSection implements Section {
  readonly icon = 'thermometer';
  readonly name = 'Rooms';
  readonly #setup: Setup;

  constructor(setup: Setup) {
    this.#setup = setup;
  }

  get #rooms(): RoomConfig[] {
    return this.#setup.draft.house.rooms ?? [];
  }

  /** Areas that are not a room yet. */
  get #found() {
    const names = this.#rooms.map(({ name }) => name.toLowerCase());
    const used = new Set(this.#rooms.flatMap(sensorsIn));
    return this.#setup.search
      .rooms(this.#setup.draft.house.systems.flatMap(({ zones }) => zones.map(({ entity }) => entity)))
      .filter(({ room }) => !names.includes(room.name.toLowerCase()) && !sensorsIn(room).every((id) => used.has(id)));
  }

  get summary(): string {
    const rooms = this.#rooms;
    if (rooms.length) return inShort(rooms.map(({ name }) => name));
    const found = this.#found.length;
    if (found) return `None yet, ${found} found in your home`;
    return zonesIn(this.#setup).length > 1 ? 'None, so each thermostat stands for its zone' : 'None, so the thermostat stands for the whole house';
  }

  get attention(): boolean {
    return this.#rooms.some((room) => [...sensorsIn(room), ...(room.extras ?? []).map(({ entity }) => entity)].some((id) => !this.#setup.search.exists(id)));
  }

  render(): TemplateResult {
    const { draft, fields, change } = this.#setup;
    return html`
      <p class="tip">Rooms with sensors of their own. The card names the one that is too warm or too cold.</p>
      ${repeat(this.#rooms, (_, n) => n, (room, n) => this.#room(room, n))}
      ${fields.offers(this.#found.map(({ room, detail }) => ({ name: room.name, detail, add: () => change(draft.add(['house', 'rooms'], room)) })))}
      <button type="button" class="add" @click=${() => change(draft.add(['house', 'rooms'], { name: this.#newName() }))}>${icon('add', 18)}Add a room</button>`;
  }

  #newName(): string {
    const names = this.#rooms.map(({ name }) => name);
    let n = names.length + 1;
    while (names.includes(`Room ${n}`)) n++;
    return `Room ${n}`;
  }

  /** With one thermostat it holds the temperature of every room, and there is only one room in the picture. */
  #zone({ zones = [], kind }: RoomConfig, n: number): TemplateResult | typeof nothing {
    const { draft, fields, change } = this.#setup;
    const all = zonesIn(this.#setup);
    if (all.length < 2) return nothing;
    const main = zones.find((zone) => all.some(([entity]) => entity === zone));
    return html`<div class="pair">
      ${fields.choice({
        label: 'Main thermostat', value: main, options: [['', 'Not said'], ...all],
        change: (next) => change(draft.set(['house', 'rooms', n, 'zones'], next ? [next, ...zones.filter((zone) => zone !== next)] : undefined)),
      })}
      ${fields.choice({ label: 'What kind of room?', value: kind, options: KINDS, change: (next) => change(draft.set(['house', 'rooms', n, 'kind'], next)) })}</div>
      <small>${main ? 'The room is too warm or too cold by what this thermostat holds. The kind of room picks the furniture in the picture.' : 'Until you say, the card goes by the first thermostat.'}</small>`;
  }

  #room(room: RoomConfig, n: number): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const path = ['house', 'rooms', n] as const;
    const gone = sensorsIn(room).some((id) => !search.exists(id));
    const given = READINGS.filter(([reading]) => sensorsOf(room[reading]).length).map(([, label]) => label);
    return html`<details class="part">
      <summary><span><b>${room.name}</b><small class=${gone ? 'warning' : ''}>${gone ? 'A sensor is gone' : given.length ? given.join(', ') : `${count(0, 'sensor')} yet`}</small></span></summary>
      <div class="inside">
        ${fields.text({ label: 'Name', value: room.name, change: (name) => name && change(draft.set([...path, 'name'], name)) })}
        ${this.#zone(room, n)}
        ${READINGS.map(([reading, label]) => {
          const values = sensorsOf(room[reading]);
          return fields.entities({
            label, values, filter: [{ domain: 'sensor', device_class: ROOM_SENSORS[reading] }],
            ...(values.length > 1 && { help: TOGETHER[reading]! }),
            change: (next) => change(draft.set([...path, reading], next)),
          });
        })}
        ${fields.named({
          items: room.extras ?? [], label: 'Other sensors in this room', add: 'Add a sensor', filter: ANYTHING,
          help: 'Shown as they are in the room’s details, and never judged.',
          change: (items) => change(draft.set([...path, 'extras'], items)),
        })}
        <button type="button" class="plain" @click=${({ target }: Event) => {
          // The next room takes this one's place on the page, and must not be found open.
          (target as HTMLElement).closest('details')!.open = false;
          change(draft.remove(['house', 'rooms'], n));
        }}>${icon('remove', 18)}Remove ${room.name}</button>
      </div>
    </details>`;
  }
}
