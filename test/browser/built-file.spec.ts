import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Users get exactly this file, so it is tested as they load it: alone, as a module, from a plain page.
test('the built file works on its own', async ({ page }) => {
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.goto('/blank');
  await page.addScriptTag({ path: 'dist/ha-hvac-pb-card.js', type: 'module' });
  await page.waitForFunction(() => customElements.get('hvac-card'));

  const result = await page.evaluate(async () => {
    const card = document.createElement('hvac-card') as HTMLElement & {
      setConfig(config: unknown): void;
      hass: unknown;
      updateComplete: Promise<unknown>;
    };
    card.setConfig({ house: { systems: [{ zones: [{ entity: 'climate.a' }] }] } });
    card.hass = {
      states: {
        'climate.a': { state: 'off', attributes: { hvac_action: 'off' }, last_updated: '2026-01-10T12:00:00Z' },
      },
      config: { unit_system: { temperature: '°C' } },
    };
    document.body.append(card);
    await card.updateComplete;
    const listed = (window as unknown as { customCards: { type: string }[] }).customCards.map(({ type }) => type);
    return { heading: card.shadowRoot?.querySelector('h2')?.textContent, listed, dialog: customElements.get('hvac-card-editor') !== undefined };
  });

  expect(result).toEqual({ heading: 'Off', listed: ['hvac-card'], dialog: true });
});

test('the built file carries the licences of what is inside it', () => {
  const file = readFileSync('dist/ha-hvac-pb-card.js', 'utf8');
  expect(file).toMatch(/^\/\*!/);
  expect(file).toContain('MIT License');
  expect(file).toContain('BSD 3-Clause License');
  expect(file).toContain('Google LLC');
});
