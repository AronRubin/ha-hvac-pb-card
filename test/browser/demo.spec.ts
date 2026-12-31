import { expect, test, type Locator, type Page } from '@playwright/test';
import { scenarios } from '../../demo/scenarios/index.ts';

const open = async (page: Page, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/?${query}`);
  const card = page.locator('hvac-card');
  await expect(card.locator('.picture')).toBeVisible();
  await expect(card.getByText('Reading the past')).toHaveCount(0);
  return { card, errors };
};

for (const { id } of scenarios)
  test(`${id} draws without errors and fits a narrow phone`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const { card, errors } = await open(page, `scenario=${id}&width=344`);
    await expect(card.getByRole('heading', { level: 2 })).not.toBeEmpty();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(errors).toEqual([]);
  });

test('the picture says in words what it shows', async ({ page }) => {
  const { card } = await open(page, 'scenario=heating-evening');
  await expect(card.getByRole('img', { name: /^Heating, low\. 69° indoors\. \d+° outdoors\. Air goes round at 760 cfm\. Heat is leaving/ })).toBeVisible();
});

test('the card follows a dark theme', async ({ page }) => {
  const { card } = await open(page, 'theme=dark');
  await expect(card.locator('ha-card')).toHaveCSS('background-color', 'rgb(28, 28, 28)');
  await expect(card).toHaveAttribute('dark', '');
});

test('the chart grows on touch and reads out a moment by mouse and by keyboard', async ({ page }) => {
  const { card } = await open(page, 'scenario=heating-evening');
  await card.getByRole('button', { name: /^Enlarge the chart/ }).click();
  const chartBox = () => card.locator('.chart').boundingBox();
  const before = await chartBox();
  const readout = card.locator('.readout');
  await expect(readout).toContainText('Now');
  const chart = card.getByRole('group', { name: /arrow keys/ });
  await chart.hover({ position: { x: 40, y: 60 } });
  await expect(readout).not.toContainText('Now');
  expect(await chartBox()).toEqual(before);
  await page.mouse.move(0, 0);
  await expect(readout).toContainText('Now');
  await chart.focus();
  await page.keyboard.press('ArrowRight');
  await expect(readout).toContainText('min an hour');
  await page.keyboard.press('Escape');
  await expect(readout).toContainText('Now');
  await card.getByRole('button', { name: /^Shrink the chart/ }).click();
  await expect(readout).toHaveCount(0);
});

test('a row opens and closes, and stays as the person left it', async ({ page }) => {
  const { card } = await open(page, 'scenario=cooling');
  const comfort = card.getByRole('button', { name: /^Comfort/ });
  await expect(comfort).toHaveAttribute('aria-expanded', 'true');
  await comfort.click();
  await expect(comfort).toHaveAttribute('aria-expanded', 'false');
  await card.getByRole('button', { name: /^Air quality/ }).click();
  await expect(card.getByText('AQI 63 · fair')).toBeVisible();
  await expect(comfort).toHaveAttribute('aria-expanded', 'false');
});

test('the index sums up the air outside, and the details name what is in it', async ({ page }) => {
  const { card } = await open(page, 'scenario=smoke');
  await expect(card.getByText('AQI 172, poor')).toBeVisible();
  await expect(card.getByText(/^PM2\.5/)).toHaveCount(0);
  for (const [name, value] of [['Outside air', 'AQI 172 · poor'], ['Fine particles outside', '86 µg/m³ · poor'], ['Outdoor PM10', '112 µg/m³']])
    await expect(card.locator('.fact', { has: page.getByText(name!, { exact: true }) })).toContainText(value!);
});

test('a moment is in the same place in the chart and in every row', async ({ page }) => {
  for (const width of [344, 430]) {
    const { card } = await open(page, `scenario=heating-evening&width=${width}`);
    const middle = async (part: Locator) => { const box = (await part.boundingBox())!; return box.x + box.width / 2; };
    const now = await middle(card.locator('.chart text', { hasText: /^now$/ }));
    const rows = card.locator('.recent');
    await expect(rows).toHaveCount(3);
    for (const dot of await rows.locator('circle').all()) expect(Math.abs((await middle(dot)) - now)).toBeLessThan(1);
    await card.getByRole('button', { name: /^Enlarge the chart/ }).click();
    const chart = card.getByRole('group', { name: /arrow keys/ });
    await chart.focus();
    for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowLeft');
    const read = await middle(chart.locator('path[stroke-dasharray="3 3"]').last());
    expect(read).toBeLessThan(now - 5);
    await expect(rows.locator('.reading')).toHaveCount(3);
    for (const line of await rows.locator('.reading').all()) expect(Math.abs((await middle(line)) - read)).toBeLessThan(1);
  }
});

test('a window can be marked as open on purpose, and stays marked', async ({ page }) => {
  // The mark belongs to the moment the window opened, so the clock must stand still between the two visits.
  await page.clock.setFixedTime(new Date(2026, 0, 10, 12));
  const { card } = await open(page, 'scenario=window-open');
  await card.getByRole('button', { name: 'It’s open on purpose' }).click();
  await expect(card.getByText('Windows open on purpose')).toBeVisible();
  const again = await open(page, 'scenario=window-open');
  await expect(again.card.getByText('Windows open on purpose')).toBeVisible();
});

test('touching the furnace names each part with what it does or has left, and touching again goes back', async ({ page }) => {
  const { card } = await open(page, 'scenario=warming-up');
  const parts = card.getByRole('listitem');
  await expect(parts).toHaveCount(0);
  await card.getByRole('button', { name: 'Look at the equipment up close' }).click();
  await expect(parts).toHaveText([/Humidifier pad\s*72% left/, /Cooling coil\s*Resting/, /Burner\s*\d+%/, /Blower\s*[\d,]+ cfm/, /Filter\s*8% left, due/, /UV lamp\s*5% left, due/, /Electrostatic cell\s*No reading/]);
  await card.getByRole('button', { name: 'Back to the whole house' }).click();
  await expect(parts).toHaveCount(0);
});

test('the words on the sky never lie over the house, however long they are', async ({ page }) => {
  for (const width of [300, 344, 430]) {
    const { card } = await open(page, `scenario=silent&width=${width}`);
    const [words, house] = [(await card.locator('.outside').boundingBox())!, (await card.locator('.picture').boundingBox())!];
    // The roof's lower corner stands 46% of the picture's height below its top.
    expect(words.y + words.height).toBeLessThan(house.y + house.height * 0.4);
  }
});

test('the line that says what is held asks Home Assistant for its own dialog', async ({ page }) => {
  const { card } = await open(page, 'scenario=heating-evening');
  const asked = page.evaluate(
    () => new Promise((resolve) => addEventListener('hass-more-info', (event) => resolve((event as CustomEvent).detail), { once: true })),
  );
  await card.getByRole('button', { name: /^Open the thermostat/ }).click();
  expect(await asked).toEqual({ entityId: 'climate.downstairs' });
});

test('nothing moves for someone who asked for less motion', async ({ page }) => {
  const running = () => page.evaluate(() => document.querySelector('hvac-card')!.shadowRoot!.getAnimations().length);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'scenario=heating-evening');
  await expect.poll(running).toBeGreaterThan(5);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(running).toBe(0);
});

test('nothing moves while the system rests, except heat crossing the walls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'scenario=resting');
  const moving = (inWalls: boolean) =>
    page.evaluate((walls) => document.querySelector('hvac-card')!.shadowRoot!.getAnimations()
      .filter((a) => !!((a.effect as KeyframeEffect).target as Element).closest('.through-walls') === walls).length, inWalls);
  await expect.poll(() => moving(true)).toBeGreaterThan(0);
  expect(await moving(false)).toBe(0);
});

test('no star shines through the house', async ({ page }) => {
  const { card } = await open(page, 'scenario=resting&width=430');
  await card.evaluate((element) => {
    const at = element as unknown as { hass: { states: Record<string, object> } };
    const states = { ...at.hass.states, 'weather.home': { ...at.hass.states['weather.home'], state: 'clear-night' }, 'sun.sun': { ...at.hass.states['sun.sun'], attributes: { elevation: -30, rising: false } } };
    at.hass = Object.create(at.hass, { states: { value: states } }) as typeof at.hass;
  });
  const stars = card.locator('.picture g[fill="#fff"] > circle');
  await expect(stars.first()).toBeAttached();
  const spots = await stars.evaluateAll((all) => all.map((star) => [Number(star.getAttribute('cx')), Number(star.getAttribute('cy'))] as const));
  expect(spots.length).toBeGreaterThan(25);
  // The roof runs from its ridge at 236, 60 down to the eaves at 58 and 414, 151.
  expect(spots.filter(([x, y]) => x > 58 && x < 414 && y > 60 + Math.abs(x - 236) * 0.51)).toEqual([]);
});
