import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '../src/index.ts';
import './stand-in/ha-card.ts';
import { HvacCard } from '../src/HvacCard.ts';
import type { HvacCardConfig } from '../src/HvacCardConfig.ts';
import type { HvacCardEditor } from '../src/setup/HvacCardEditor.ts';
import { scenarios } from './scenarios/index.ts';
import { StandInHome } from './stand-in/StandInHome.ts';

// ?scenario=heating-evening&theme=dark opens the page on one scenario, for tests and pictures.
const query = new URLSearchParams(location.search);
const form = document.querySelector('form')!;
const scenarioSelect = form.elements.namedItem('scenario') as HTMLSelectElement;
const themeSelect = form.elements.namedItem('theme') as HTMLSelectElement;
const widthSelect = form.elements.namedItem('width') as HTMLSelectElement;
const setupSelect = form.elements.namedItem('setup') as HTMLSelectElement;
const prefersDark = matchMedia('(prefers-color-scheme: dark)');

scenarioSelect.append(...scenarios.map(({ id, title }) => new Option(title, id)));
scenarioSelect.value = query.get('scenario') ?? scenarios[0]!.id;
themeSelect.value = query.get('theme') ?? 'auto';
const width = query.get('width') ?? '430';
if (![...widthSelect.options].some(({ value }) => value === width)) widthSelect.append(new Option(`${width} pixels`, width));
widthSelect.value = width;
setupSelect.value = query.get('setup') ?? '';

function show(): void {
  const dark = themeSelect.value === 'auto' ? prefersDark.matches : themeSelect.value === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--card-width', `${widthSelect.value}px`);
  const scenario = scenarios.find(({ id }) => id === scenarioSelect.value)?.play();
  if (!scenario) throw new Error(`No scenario called ${query.get('scenario')}`);
  const card = document.createElement('hvac-card') as HvacCard;
  const home = new StandInHome(scenario, { dark });
  const setup = setupSelect.value;
  const config: HvacCardConfig = { type: 'custom:hvac-card', ...(setup === 'new' ? HvacCard.getStubConfig(home) : scenario.config) };
  card.setConfig(config);
  card.now = () => home.now.getTime();
  card.hass = home;
  document.querySelector('#card')!.replaceChildren(card);
  document.querySelector('#setup')!.replaceChildren(...(setup ? [dialogFor(card, home, config)] : []));
}

/** The dialog as Home Assistant hosts it: every change goes to the card and comes back to the dialog, frozen. */
function dialogFor(card: HvacCard, home: StandInHome, config: HvacCardConfig): HTMLElement {
  const dialog = HvacCard.getConfigElement() as HvacCardEditor;
  dialog.hass = home;
  dialog.setConfig(freeze(config));
  dialog.addEventListener('config-changed', (event) => {
    const { config: next } = (event as CustomEvent<{ config: HvacCardConfig }>).detail;
    dialog.setConfig(freeze(next));
    card.setConfig(next);
  });
  return dialog;
}

function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(Object.freeze(value)).forEach(freeze);
  return value;
}

form.addEventListener('change', show);
prefersDark.addEventListener('change', show);
// Home Assistant brings Roboto, and names are fitted to its letters, so nothing is drawn or measured without it.
await Promise.all([400, 500, 700].map((weight) => document.fonts.load(`${weight} 16px Roboto`)));
show();
