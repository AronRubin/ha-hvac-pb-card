import { expect, test, type Page } from '@playwright/test';
import { STARTS, toQuery } from '../../demo/builder/Blueprint.ts';

const open = async (page: Page, query = '') => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(`/${query && `?${query}`}`);
  const card = page.locator('#stage hvac-card:not(.coming)');
  await expect(card.locator('.picture')).toBeVisible();
  return { card, errors, yaml: page.locator('#yaml') };
};

for (const { name, blueprint } of STARTS)
  test(`${name} opens from its address and fits a narrow phone`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const { card, errors } = await open(page, toQuery(blueprint));
    await expect(card.getByRole('heading', { level: 2 })).not.toBeEmpty();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(errors).toEqual([]);
  });

test('the card, its settings and the address follow what is chosen', async ({ page }) => {
  const { card, yaml, errors } = await open(page);
  await page.getByRole('radio', { name: 'Heat pump, backup heat' }).check();
  await expect(yaml).toContainText('type: heat_pump');
  await expect(page.getByRole('checkbox', { name: 'Air conditioner' })).toBeDisabled();
  await page.getByRole('radio', { name: '4', exact: true }).check();
  await expect(card.getByText('Kitchen').first()).toBeVisible();
  await page.getByRole('checkbox', { name: 'Space heater' }).check();
  await expect(yaml).toContainText('kind: space_heater');
  await page.getByRole('radio', { name: 'A window is open' }).check();
  await expect(card.getByText('Windows open').first()).toBeVisible();
  await expect(page.locator('#stage hvac-card')).toHaveCount(1);
  expect(new URL(page.url()).search).toContain('heating=heat_pump&zones=4');

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Heat pump, backup heat' })).toBeChecked();
  await expect(card.getByText('Windows open').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('choices follow the arrow keys, and what happened is said', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Cold', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Bitter cold' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Bitter cold' })).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-weather', 'freezing');
  await expect(page.getByRole('status')).toHaveText(/^Heating/);
});

test('the theme button changes the page and the card', async ({ page }) => {
  const { card } = await open(page);
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(card).toHaveAttribute('dark', '');
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible();
});

test('a phone keeps the picture in sight and shows the rest when asked', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const { card } = await open(page);
  await page.getByRole('radio', { name: 'Smoke', exact: true }).scrollIntoViewIfNeeded();
  await expect(card.locator('.picture')).toBeInViewport();
  const button = page.locator('#whole');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  const height = async () => (await page.locator('#stage').boundingBox())!.height;
  const before = await height();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(await height()).toBeGreaterThan(before * 1.5);
});
