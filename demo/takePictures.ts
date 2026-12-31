import { chromium } from '@playwright/test';
import { preview } from 'vite';

// The pictures in the README, taken from the built demo: `npm run pictures`. Only invented homes are in them.
const PICTURES = [
  { file: 'heating', query: 'scenario=heating-evening', part: 'ha-card' },
  { file: 'zones', query: 'scenario=four-zones', part: '.picture' },
];

const server = await preview({ configFile: 'vite.demo.config.ts', build: { outDir: '../demo-dist' }, preview: { port: 4193 } });
const browser = await chromium.launch();
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 480, height: 1400 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    for (const { file, query, part } of PICTURES) {
      await page.goto(`${server.resolvedUrls!.local[0]}?${query}&theme=${theme}`);
      const card = page.locator('hvac-card');
      await card.locator('.picture').waitFor();
      await card.getByText('Reading the past').waitFor({ state: 'detached' });
      await card.locator(part).screenshot({ path: `docs/pictures/${file}-${theme}.png` });
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
