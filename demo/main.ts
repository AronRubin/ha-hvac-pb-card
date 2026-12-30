import '../src/index.ts';
import './stand-in/ha-card.ts';
import type { HvacCard } from '../src/HvacCard.ts';
import { scenarios } from './scenarios/index.ts';
import { StandInHome } from './stand-in/StandInHome.ts';

// ?scenario=heating-evening&theme=dark opens the page on one scenario, for tests and pictures.
const query = new URLSearchParams(location.search);
const form = document.querySelector('form')!;
const scenarioSelect = form.elements.namedItem('scenario') as HTMLSelectElement;
const themeSelect = form.elements.namedItem('theme') as HTMLSelectElement;

scenarioSelect.append(...scenarios.map(({ id, title }) => new Option(title, id)));
scenarioSelect.value = query.get('scenario') ?? scenarios[0]!.id;
themeSelect.value = query.get('theme') ?? 'auto';

function show(): void {
  document.documentElement.dataset.theme = themeSelect.value;
  const scenario = scenarios.find(({ id }) => id === scenarioSelect.value);
  if (!scenario) throw new Error(`No scenario called ${query.get('scenario')}`);
  const card = document.createElement('hvac-card') as HvacCard;
  card.setConfig({
    type: 'custom:hvac-card',
    weather: 'weather.home',
    systems: [{ zones: [{ entity: 'climate.downstairs' }] }],
  });
  card.hass = new StandInHome(scenario);
  document.querySelector('#card')!.replaceChildren(card);
}

form.addEventListener('change', show);
show();
