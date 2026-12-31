import { expect, test, type Locator, type Page } from '@playwright/test';

type Saved = { house: { systems: { zones: { entity: string }[]; parts?: { type: string }[] }[]; [key: string]: unknown }; [key: string]: unknown };

/** Opens the dialog beside the card, and keeps what it saves. */
const open = async (page: Page, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => addEventListener('config-changed', (event) => ((window as unknown as { saved: unknown }).saved = (event as CustomEvent<{ config: unknown }>).detail.config)));
  await page.goto(`/?${query}`);
  const dialog = page.locator('hvac-card-editor');
  await expect(dialog.locator('.section')).toHaveCount(6);
  const section = async (name: string): Promise<Locator> => {
    const found = dialog.locator('.section').filter({ has: page.locator('summary b', { hasText: new RegExp(`^${name}$`) }) });
    await found.locator('> summary').click();
    return found;
  };
  return { dialog, section, errors, card: page.locator('hvac-card'), saved: () => page.evaluate(() => (window as unknown as { saved: Saved }).saved) };
};

const fill = async (field: Locator, value: string) => {
  await field.fill(value);
  await field.blur();
};

test('a card just added is already set up with what is certain, and says so while every section is closed', async ({ page }) => {
  const { dialog, card, errors } = await open(page, 'scenario=busy-home&setup=new');
  await expect(dialog.locator('.section > summary')).toHaveText([
    /Heating and cooling\s*Downstairs, Upstairs · 6 parts/, /Rooms\s*None yet, 4 found/, /Air\s*Outdoor air · 4 more found/, /Weather\s*Home/, /House\s*About 16,000 ft³, a typical house/, /Look\s*Standard/,
  ]);
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Heating, low');
  expect(errors).toEqual([]);
});

test('the whole dialog can be filled in on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { dialog, errors } = await open(page, 'scenario=busy-home&setup=new&width=344');
  await dialog.evaluate((element) => element.shadowRoot!.querySelectorAll('details').forEach((details) => (details.open = true)));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test('a room found in the home is one touch away, and the card shows it', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=busy-home&setup=new');
  const rooms = await section('Rooms');
  await rooms.getByRole('button', { name: 'Add Office' }).click();
  await rooms.getByRole('button', { name: 'Add Bedroom' }).click();
  expect((await saved()).house.rooms).toEqual([
    { name: 'Office', temperature: ['sensor.office_temperature'], humidity: ['sensor.office_humidity'] },
    { name: 'Bedroom', temperature: ['sensor.bedroom_temperature'], co2: ['sensor.bedroom_co2'] },
  ]);
  await expect(card.getByText('Rooms 68–69°')).toBeVisible();
  await expect(rooms.getByRole('button', { name: 'Add Office' })).toHaveCount(0);
});

test('a separate thermostat is only added once its owner has said whose equipment it runs', async ({ page }) => {
  const { section, saved } = await open(page, 'scenario=busy-home&setup=new');
  const heating = await section('Heating and cooling');
  await heating.getByRole('button', { name: 'Add Office' }).click();
  await expect(heating.getByText('Does Office run the same equipment?')).toBeVisible();
  expect(await saved()).toBeUndefined();
  await heating.getByRole('button', { name: 'No, its own equipment' }).click();
  expect((await saved()).house.systems).toMatchObject([{}, { zones: [{ entity: 'climate.office' }], parts: [{ type: 'air_conditioner' }] }]);
  await expect(heating.getByText('The card shows only the first thermostat so far')).toBeVisible();
});

test('unticking a part takes it out of the picture, and ticking it again brings its sensor back', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=heating-evening&setup=new');
  const heating = await section('Heating and cooling');
  await card.getByRole('button', { name: 'Look at the equipment up close' }).click();
  await expect(card.getByRole('listitem').filter({ hasText: 'UV lamp' })).toHaveCount(1);
  const lamp = heating.getByRole('checkbox', { name: 'UV lamp' });
  await lamp.uncheck();
  await expect(card.getByRole('listitem').filter({ hasText: 'UV lamp' })).toHaveCount(0);
  await lamp.check();
  expect((await saved()).house.systems[0]!.parts).toContainEqual({ type: 'uv_lamp', remaining: 'sensor.uv_lamp_life' });
});

test('the size of the house replaces the typical one, and the card stops saying “about”', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=no-air-sensors&setup=new');
  await expect(card.getByText(/^Air filtered about \d+×$/)).toBeVisible();
  const house = await section('House');
  await fill(house.getByLabel('Floor area'), '1500');
  await fill(house.getByLabel('Ceiling height'), '9');
  await expect(house.locator('> summary')).toContainText('13,500 ft³');
  await expect(card.getByText(/^Air filtered \d+×$/)).toBeVisible();
  await fill(house.getByLabel('Floor area'), '-4');
  await expect(house.getByLabel('Floor area')).toHaveValue('1500');
  expect((await saved()).house).toMatchObject({ floor_area: 1500, ceiling_height: 9 });
});

test('a sensor that is gone is pointed out, and the right one offered instead', async ({ page }) => {
  const { dialog, saved, errors } = await open(page, 'scenario=heating-evening&setup=open');
  await dialog.evaluate((element) => {
    const editor = element as unknown as { setConfig(config: object): void };
    editor.setConfig({ house: { weather: 'weather.home', systems: [{ zones: [{ entity: 'climate.downstairs' }], parts: [{ type: 'filter', remaining: 'sensor.old_filter' }] }] } });
  });
  const heating = dialog.locator('.section').first();
  await expect(heating.locator('> summary')).toContainText('Needs a look');
  await heating.locator('> summary').click();
  await heating.locator('.part summary', { hasText: 'Filter' }).click();
  await expect(heating.getByText('sensor.old_filter is no longer in Home Assistant')).toBeVisible();
  await heating.getByRole('button', { name: 'Use Furnace filter left' }).click();
  expect((await saved()).house.systems[0]!.parts).toEqual([{ type: 'filter', remaining: 'sensor.furnace_filter' }]);
  await expect(heating.locator('> summary')).not.toContainText('Needs a look');
  expect(errors).toEqual([]);
});

test('without a thermostat the card asks for one, and choosing it brings its equipment', async ({ page }) => {
  const { dialog, section, card, saved } = await open(page, 'scenario=heating-evening&setup=new');
  const heating = await section('Heating and cooling');
  await heating.getByRole('button', { name: 'Remove Downstairs' }).click();
  await expect(card.getByText('Choose a thermostat in this card’s settings')).toBeVisible();
  await expect(dialog.locator('.section > summary').first()).toContainText('Choose a thermostat to begin');
  await heating.getByRole('button', { name: 'Add Downstairs' }).click();
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Heating, low');
  expect((await saved()).house.systems[0]!.parts!.length).toBeGreaterThan(4);
});

test('typing something that is no entity is refused with the reason', async ({ page }) => {
  const { section, saved } = await open(page, 'scenario=heating-evening&setup=new');
  const weather = await section('Weather');
  const own = weather.getByLabel('Your own sensor outdoors');
  await fill(own, 'my sensor');
  expect(await own.evaluate((input: HTMLInputElement) => input.validationMessage)).toContain('sensor.bedroom_temperature');
  expect(await saved()).toBeUndefined();
});

test('Home Assistant’s own picker is used when it can be loaded', async ({ page }) => {
  // Only what the dialog relies on: the properties it sets, and the event it listens to.
  await page.addInitScript(() => {
    class Picker extends HTMLElement {
      selector?: { entity: { filter: object[] } };
      label?: string;
      value?: string;
      connectedCallback() {
        this.addEventListener('click', () => this.dispatchEvent(new CustomEvent('value-changed', { detail: { value: 'sensor.bedroom_temperature' }, bubbles: true, composed: true })));
      }
    }
    class Entities extends HTMLElement {
      static async getConfigElement() { customElements.define('ha-selector', Picker); }
    }
    customElements.define('hui-entities-card', Entities);
    Object.assign(window, { loadCardHelpers: async () => ({ createCardElement: () => document.createElement('hui-entities-card') }) });
  });
  const { section, saved } = await open(page, 'scenario=heating-evening&setup=new');
  const weather = await section('Weather');
  const pickers = weather.locator('ha-selector');
  await expect(pickers).toHaveCount(2);
  expect(await pickers.last().evaluate((p) => { const { label, selector } = p as unknown as { label: string; selector: object }; return { label, selector }; }))
    .toEqual({ label: 'Your own sensor outdoors', selector: { entity: { filter: [{ domain: 'sensor', device_class: 'temperature' }] } } });
  await pickers.last().evaluate((p) => (p as HTMLElement).click());
  expect((await saved()).house.outdoor_temperature).toBe('sensor.bedroom_temperature');
});

test('lines in the chart are saved beside the house, not in it', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=heating-evening&setup=new');
  await (await section('Look')).getByRole('checkbox').check();
  const config = await saved();
  expect(config.pattern_fill).toBe(true);
  expect('pattern_fill' in config.house).toBe(false);
  await expect(card.locator('.chart path[fill^="url(#lines-heat"]').first()).toBeAttached();
});
