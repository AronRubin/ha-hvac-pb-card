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
const widthSelect = form.elements.namedItem('width') as HTMLSelectElement;
const prefersDark = matchMedia('(prefers-color-scheme: dark)');

scenarioSelect.append(...scenarios.map(({ id, title }) => new Option(title, id)));
scenarioSelect.value = query.get('scenario') ?? scenarios[0]!.id;
themeSelect.value = query.get('theme') ?? 'auto';
widthSelect.value = query.get('width') ?? '430';

function show(): void {
  const dark = themeSelect.value === 'auto' ? prefersDark.matches : themeSelect.value === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--card-width', `${widthSelect.value}px`);
  const scenario = scenarios.find(({ id }) => id === scenarioSelect.value)?.play();
  if (!scenario) throw new Error(`No scenario called ${query.get('scenario')}`);
  const card = document.createElement('hvac-card') as HvacCard;
  const home = new StandInHome(scenario, { dark });
  card.setConfig({ type: 'custom:hvac-card', ...scenario.config });
  card.now = () => home.now.getTime();
  card.hass = home;
  document.querySelector('#card')!.replaceChildren(card);
}

form.addEventListener('change', show);
prefersDark.addEventListener('change', show);
show();
