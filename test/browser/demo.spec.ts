import { expect, test, type Page } from '@playwright/test';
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
  const readout = card.locator('.readout');
  await expect(readout).toContainText('Now');
  const chart = card.getByRole('group', { name: /arrow keys/ });
  await chart.hover({ position: { x: 40, y: 60 } });
  await expect(readout).not.toContainText('Now');
  await page.mouse.move(0, 0);
  await expect(readout).toContainText('Now');
  await chart.focus();
  await page.keyboard.press('ArrowRight');
  await expect(readout).toContainText('min of the hour');
  await page.keyboard.press('Escape');
  await expect(readout).toContainText('Now');
  await card.getByRole('button', { name: 'Shrink the chart' }).click();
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

test('a window can be marked as open on purpose, and stays marked', async ({ page }) => {
  // The mark belongs to the moment the window opened, so the clock must stand still between the two visits.
  await page.clock.setFixedTime(new Date(2026, 0, 10, 12));
  const { card } = await open(page, 'scenario=window-open');
  await card.getByRole('button', { name: 'It’s open on purpose' }).click();
  await expect(card.getByText('Windows open on purpose')).toBeVisible();
  const again = await open(page, 'scenario=window-open');
  await expect(again.card.getByText('Windows open on purpose')).toBeVisible();
});

test('the thermostat button asks Home Assistant for its own dialog', async ({ page }) => {
  const { card } = await open(page, 'scenario=heating-evening');
  const asked = page.evaluate(
    () => new Promise((resolve) => addEventListener('hass-more-info', (event) => resolve((event as CustomEvent).detail), { once: true })),
  );
  await card.getByRole('button', { name: 'Thermostat' }).click();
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
  const names = () =>
    page.evaluate(() => [
      ...new Set(document.querySelector('hvac-card')!.shadowRoot!.getAnimations().map((a) => (a as CSSAnimation).animationName)),
    ]);
  await expect.poll(names).toEqual(['away']);
});
