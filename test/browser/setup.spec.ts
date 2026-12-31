import { expect, test, type Locator, type Page } from '@playwright/test';

type Saved = { house: { rooms?: object[]; systems: { zones: { entity: string }[]; parts?: { type: string }[] }[]; [key: string]: unknown }; [key: string]: unknown };

/** Opens the dialog beside the card, and keeps what it saves. */
const open = async (page: Page, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => addEventListener('config-changed', (event) => ((window as unknown as { saved: unknown }).saved = (event as CustomEvent<{ config: unknown }>).detail.config)));
  await page.goto(`/homes.html?${query}`);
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
  // The thermostat upstairs has no room of its own yet, so it stands for its zone.
  await expect(card.getByText('Rooms 67–69°')).toBeVisible();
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
});

test('with a second thermostat the dialog asks which one decides in a room, where it is and how to show them', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=two-zones&setup=open');
  await expect(card.locator('.zones p')).toHaveCount(2);
  const rooms = await section('Rooms');
  await rooms.locator('summary').filter({ hasText: /^\s*Study/ }).click();
  const decides = rooms.locator('details[open]').getByLabel('Main thermostat');
  await expect(decides).toHaveValue('climate.downstairs');
  await decides.selectOption({ label: 'Upstairs' });
  expect((await saved()).house.rooms![2]).toMatchObject({ name: 'Study', zones: ['climate.upstairs', 'climate.downstairs'] });
  const heating = await section('Heating and cooling');
  await heating.getByLabel('Where in the picture').first().selectOption({ label: 'Upstairs' });
  expect((await saved()).house.systems[0]!.zones[0]).toMatchObject({ entity: 'climate.downstairs', floor: 'upper' });
  const look = await section('Look');
  await look.getByLabel('Zones in the picture').selectOption({ label: 'A list' });
  expect((await saved()).zones_as).toBe('list');
  await expect(card.locator('.zone-list p')).toHaveCount(2);
});

test('an abbreviation is suggested, can be replaced, and is not refused when another has it', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=four-zones&setup=open&width=344');
  const heating = await section('Heating and cooling');
  const short = heating.getByLabel('Abbreviation');
  await expect(short.nth(2)).toHaveAttribute('placeholder', 'B');
  await fill(short.nth(2), 'BR');
  expect((await saved()).house.systems[0]!.zones[2]).toMatchObject({ entity: 'climate.bedrooms', abbreviation: 'BR' });
  await expect(card.locator('.zones span').nth(1)).toHaveText('BR');
  await fill(short.nth(1), 'br');
  await expect(heating.getByText('Bedrooms has the same one.')).toBeVisible();
});

test('a heater can be moved to a room of its own, and made a unit on the wall', async ({ page }) => {
  const { section, card, saved } = await open(page, 'scenario=space-heater&setup=open');
  const heating = await section('Heating and cooling');
  await expect(card.locator('.zones p')).toHaveCount(0);
  await heating.getByLabel('Which room is it in?').selectOption({ label: 'A room of its own' });
  await expect(card.locator('.zones p')).toHaveCount(2);
  await heating.getByLabel('What kind of equipment is it?').nth(1).selectOption({ label: 'A unit on a room’s wall' });
  await expect(card.locator('.look.wall_unit')).toHaveCount(1);
  expect((await saved()).house.systems[1]).toEqual({ kind: 'wall_unit', zones: [{ entity: 'climate.study_heater', name: 'Study heater' }] });
});

test('with one thermostat the dialog asks nothing about zones', async ({ page }) => {
  const { section } = await open(page, 'scenario=heating-evening&setup=open');
  const rooms = await section('Rooms');
  await rooms.locator('summary').filter({ hasText: /^\s*Study/ }).click();
  await expect(rooms.getByLabel('Main thermostat')).toHaveCount(0);
  await expect((await section('Heating and cooling')).getByLabel('Abbreviation')).toHaveCount(0);
  await expect((await section('Look')).getByLabel('Zones in the picture')).toHaveCount(0);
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

test('an ecobee just added asks what heats the home, and offers its room sensors by name', async ({ page }) => {
  const { section, card, saved, errors } = await open(page, 'scenario=ecobee&setup=new');
  const heating = await section('Heating and cooling');
  const question = heating.getByText('The thermostat doesn’t say what heats your home');
  await expect(question).toBeVisible();
  await heating.getByRole('checkbox', { name: 'Furnace burner' }).check();
  await expect(question).toHaveCount(0);
  // Its second stage was seen in the past week, so the card can tell low from flat out.
  await expect(card.getByRole('heading', { level: 2 })).toHaveText(/^Heating, (low|high|flat out)$/);
  const rooms = await section('Rooms');
  await rooms.getByRole('button', { name: 'Add Nursery' }).click();
  expect((await saved()).house.rooms).toEqual([{ name: 'Nursery', temperature: ['sensor.nursery_temperature'] }]);
  expect(errors).toEqual([]);
});

test('a weather source without an hourly forecast says so and offers a better one', async ({ page }) => {
  const { dialog, section, saved } = await open(page, 'scenario=ecobee&setup=new');
  const weather = await section('Weather');
  await expect(weather.getByText('no hourly forecast')).toHaveCount(0);
  await fill(weather.getByLabel('Weather', { exact: true }), 'weather.downstairs');
  await expect(weather.getByText('This one has no hourly forecast')).toBeVisible();
  await weather.getByRole('button', { name: 'Add Home' }).click();
  await expect(dialog.getByText('This one has no hourly forecast')).toHaveCount(0);
  expect((await saved()).house.weather).toBe('weather.home');
});

test('a Honeywell humidifier that only may run is not a sensor for when it does', async ({ page }) => {
  const { section } = await open(page, 'scenario=honeywell&setup=new');
  const heating = await section('Heating and cooling');
  await heating.locator('.part summary', { hasText: 'Humidifier' }).click();
  await fill(heating.getByLabel('Shows whether it runs'), 'humidifier.downstairs_humidifier');
  await expect(heating.getByText('This one only says whether it may run')).toBeVisible();
});

test('a floor area that a volume overrules says so, and can take over', async ({ page }) => {
  const { section, saved } = await open(page, 'scenario=heating-evening&setup=open');
  const house = await section('House');
  await expect(house.getByText('Not used, because the volume below is filled in')).toHaveCount(0);
  // The volume's help names the floor area too.
  await fill(house.getByRole('spinbutton', { name: 'Floor area ft²' }), '1500');
  await expect(house.getByText('Not used, because the volume below is filled in')).toBeVisible();
  await expect(house.locator('> summary')).toContainText('15,000 ft³');
  await house.getByRole('button', { name: 'Use floor area and height' }).click();
  await expect(house.locator('> summary')).toContainText('About 12,000 ft³');
  expect('volume' in (await saved()).house).toBe(false);
});

test('a pollutant outdoors is added without asking for a scale', async ({ page }) => {
  const { section, card, saved, errors } = await open(page, 'scenario=smoke&setup=new');
  const air = await section('Air');
  await expect(air.getByLabel('What does it measure?')).toHaveCount(1);
  await air.getByRole('button', { name: 'Add Outdoor PM10' }).click();
  await expect(air.getByText('The US index stands for the air outside.')).toBeVisible();
  await expect(air.getByLabel('What does it measure?')).toHaveCount(1);
  expect((await saved()).house.outdoor_air).toEqual([{ entity: 'sensor.outdoor_index', scale: 'us_aqi' }, { entity: 'sensor.outdoor_pm10' }]);
  await card.getByRole('button', { name: /^Air quality/ }).click();
  await expect(card.getByText('Outdoor PM10')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the air conditioner follows its outdoor unit, and an amount asks for its maximum', async ({ page }) => {
  const { section, card, saved, errors } = await open(page, 'scenario=two-stage&setup=new');
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Cooling, high');
  const heating = await section('Heating and cooling');
  const cooler = heating.locator('.part').filter({ has: page.locator('summary b', { hasText: /^Air conditioner$/ }) });
  await expect(cooler.locator('summary')).toContainText('Outdoor unit status');
  await cooler.locator('summary').click();
  const effort = cooler.getByLabel('How hard it works');
  await expect(effort).toHaveValue('sensor.outdoor_unit');
  await expect(cooler.getByLabel(/^The most it reaches/)).toHaveCount(0);
  await fill(effort, 'sensor.furnace_airflow');
  await fill(cooler.getByRole('spinbutton', { name: /^The most it reaches/ }), '1100');
  const parts = (await saved()).house.systems[0]!.parts!;
  expect(parts.find(({ type }) => type === 'air_conditioner')).toEqual({ type: 'air_conditioner', effort: 'sensor.furnace_airflow', max_effort: 1100 });
  expect(errors).toEqual([]);
});

test('a heat pump takes the place of the air conditioner, and asks for its backup', async ({ page }) => {
  const { section, card, saved, errors } = await open(page, 'scenario=honeywell&setup=new');
  const heating = await section('Heating and cooling');
  await expect(heating.getByText('The thermostat doesn’t say what heats your home.')).toBeVisible();
  await heating.getByRole('checkbox', { name: 'Heat pump' }).check();
  await expect(heating.getByRole('checkbox', { name: 'Air conditioner' })).not.toBeChecked();
  await expect(heating.getByText('If a furnace or electric heater helps the heat pump')).toBeVisible();
  await heating.getByRole('checkbox', { name: 'Electric heater' }).check();
  await expect(heating.getByText('If a furnace or electric heater helps the heat pump')).toHaveCount(0);
  expect((await saved()).house.systems[0]!.parts!.map(({ type }) => type)).toEqual(['fan', 'humidifier', 'heat_pump', 'electric_heater']);
  await card.getByRole('button', { name: 'Look at the equipment up close' }).click();
  await expect(card.locator('.parts li', { hasText: 'Backup heat' })).toContainText('Not reporting');
  expect(errors).toEqual([]);
});
