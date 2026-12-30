import { defineConfig, devices } from '@playwright/test';

const port = 4187;

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  // The built file is tested too, so build it before the page opens.
  webServer: {
    command: `npm run build && npm run demo -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
  },
});
