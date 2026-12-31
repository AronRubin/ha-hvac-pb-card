import { html, nothing, type TemplateResult } from 'lit';
import type { Section, Setup } from './Section.ts';

/** Where the weather comes from. */
export class WeatherSection implements Section {
  readonly icon = 'cloud';
  readonly name = 'Weather';
  readonly #setup: Setup;

  constructor(setup: Setup) {
    this.#setup = setup;
  }

  get summary(): string {
    const { weather } = this.#setup.draft.house;
    return weather ? this.#setup.search.nameOf(weather) : 'Not set, so nothing can be compared with the weather';
  }

  get attention(): boolean {
    const { weather, outdoor_temperature: sensor } = this.#setup.draft.house;
    return !weather || [weather, sensor].some((id) => id && !this.#setup.search.exists(id));
  }

  render(): TemplateResult {
    const { draft, search, fields, change } = this.#setup;
    const { weather, outdoor_temperature: sensor, systems } = draft.house;
    const all = search.weathers;
    const others = all.filter(({ entity }) => entity !== weather);
    const onlyDays = all.some(({ entity, hourly }) => entity === weather && !hourly);
    const better = weather ? (onlyDays ? others.filter(({ hourly }) => hourly) : []) : others;
    const found = search.outdoorTemperatures(systems.flatMap(({ zones }) => zones.map(({ entity }) => entity)));
    const use = (key: string) => (entity: string | undefined) => change(draft.set(['house', key], entity));
    return html`
      ${fields.entity({
        label: 'Weather', filter: [{ domain: 'weather' }], value: weather, instead: others[0]?.entity, change: use('weather'),
        help: onlyDays
          ? 'This one has no hourly forecast, so the card can’t say how the hours ahead will be.'
          : 'Tells how hard the system should be working, now and in the hours ahead.',
      })}
      ${fields.offers(better.map(({ entity, name, detail }) => ({ name, detail, add: () => use('weather')(entity) })))}
      ${fields.entity({
        label: 'Your own sensor outdoors', filter: [{ domain: 'sensor', device_class: 'temperature' }], value: sensor, change: use('outdoor_temperature'),
        help: found.find(({ entity }) => entity === sensor)?.onEquipment
          ? 'This one sits on the equipment, where sun and exhaust can make it read many degrees too high.'
          : 'Optional. Shows the temperature now. The work is still judged by the weather above, because a sensor may stand in the sun.',
      })}
      ${sensor
        ? nothing
        : fields.offers(found.map(({ entity, name, detail, onEquipment }) => ({ name, detail: `${detail}${onEquipment ? ' · on the equipment, may read too high' : ''}`, add: () => use('outdoor_temperature')(entity) })))}`;
  }
}
