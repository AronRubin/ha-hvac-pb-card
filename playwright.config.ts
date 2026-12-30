import { defineConfig, devices } from '@playwright/test';

const port = 4187;

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  // Without a graphics card every browser paints on the processor. More of them at once only makes each one wait.
  workers: process.env.CI ? 2 : 5,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${port}`, contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  // Both the file users install and the demo are tested as built. The dev server reloads pages under Firefox.
  webServer: {
    command: `npm run build && npm run build:demo && npm run preview:demo -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
  },
});
