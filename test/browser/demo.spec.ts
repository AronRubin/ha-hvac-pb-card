import { expect, test } from '@playwright/test';

test('the demo page shows the first read of its scenario', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.goto('/?scenario=heating-evening');
  const card = page.locator('hvac-card');
  await expect(card.getByRole('heading', { name: 'Heating' })).toBeVisible();
  await expect(card.getByText('The house is at 68°, the target is 69°, it is 37° outside.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the card follows a dark theme', async ({ page }) => {
  await page.goto('/?theme=dark');
  await expect(page.locator('hvac-card ha-card')).toHaveCSS('background-color', 'rgb(28, 28, 28)');
});

test('nothing sticks out on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await expect(page.locator('hvac-card ha-card')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
