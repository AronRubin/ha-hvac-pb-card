import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '../../src/index.ts';
import '../stand-in/ha-card.ts';
import type { HvacCard } from '../../src/HvacCard.ts';
import { StandInHome } from '../stand-in/StandInHome.ts';
import { STARTS, fromQuery, settle, toQuery } from './Blueprint.ts';
import { buildHouse } from './buildHouse.ts';
import { HouseBuilder } from './HouseBuilder.ts';
import { toYaml } from './yaml.ts';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const page = document.documentElement;
const stage = find('stage');
const builder = document.querySelector('house-builder') as HouseBuilder;
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let dark = prefersDark.matches;
let latest = 0;

/** Draws the house beside the one on show, and changes over when it is finished, so that nothing blinks. */
async function show(): Promise<void> {
  const turn = ++latest;
  const { blueprint } = builder;
  const scenario = buildHouse(blueprint);
  const config = { type: 'custom:hvac-card', ...scenario.config };
  page.dataset.theme = dark ? 'dark' : 'light';
  page.dataset.weather = settle(blueprint).weather;
  builder.dark = dark;
  find('theme').textContent = dark ? 'Light theme' : 'Dark theme';
  find('yaml').textContent = toYaml(config);
  const query = toQuery(blueprint);
  history.replaceState(null, '', query ? `?${query}` : location.pathname);

  const home = new StandInHome(scenario, { dark });
  const card = document.createElement('hvac-card') as HvacCard;
  card.setConfig(config);
  card.now = () => home.now.getTime();
  card.hass = home;
  card.inert = true;
  card.className = 'coming';
  stage.append(card);
  await finished(card);
  if (turn !== latest) return card.remove();
  const before = [...stage.querySelectorAll('hvac-card')].filter((one) => one !== card);
  card.inert = false;
  card.className = '';
  if (!calm.matches && before.length) await card.animate({ opacity: [0, 1] }, { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }).finished;
  before.forEach((one) => one.remove());
  find('said').textContent = card.shadowRoot?.querySelector('h2')?.textContent ?? '';
}

/** Until the card has read the invented past, which takes a few turns, but never for long. */
async function finished(card: HvacCard): Promise<void> {
  for (let n = 0; n < 40; n++) {
    await card.updateComplete;
    await new Promise((done) => setTimeout(done, 16));
    const root = card.shadowRoot;
    if (root?.querySelector('.picture') && !root.textContent?.includes('Reading the past')) return;
  }
}

builder.addEventListener('built', () => void show());
find('theme').addEventListener('click', () => { dark = !dark; void show(); });
prefersDark.addEventListener('change', ({ matches }) => { dark = matches; void show(); });
find('whole').addEventListener('click', ({ currentTarget }) => {
  const whole = stage.parentElement!.classList.toggle('whole');
  const button = currentTarget as HTMLElement;
  button.setAttribute('aria-expanded', String(whole));
  button.textContent = whole ? 'Show only the picture' : 'Show the whole card';
});
find('copy').addEventListener('click', async ({ currentTarget }) => {
  const button = currentTarget as HTMLElement;
  try {
    await navigator.clipboard.writeText(find('yaml').textContent ?? '');
    button.textContent = 'Copied';
  } catch {
    getSelection()?.selectAllChildren(find('yaml'));
    button.textContent = 'Selected, now press Ctrl+C';
  }
  setTimeout(() => (button.textContent = 'Copy'), 2400);
});

const query = new URLSearchParams(location.search);
builder.blueprint = query.size ? fromQuery(query) : STARTS[0]!.blueprint;
// Home Assistant brings Roboto, and names are fitted to its letters, so nothing is drawn or measured without it.
await Promise.all([400, 500, 700].map((weight) => document.fonts.load(`${weight} 16px Roboto`)));
await show();
