import { defineConfig, devices } from '@playwright/test';

// Local only: playtests need a GPU-capable Chrome and are not run in CI.
// Never show a browser window on the user's screen. Default is headless; set PW_GPU=1 for
// hardware-GPU runs, which use a real window parked off-screen (headless falls back to a software GPU).
const gpu = process.env.PW_GPU === '1';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4280',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    headless: !gpu,
    launchOptions: gpu
      ? {
          args: [
            '--window-position=-32000,-32000',
            '--disable-renderer-backgrounding',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
          ],
        }
      : {},
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4280 --strictPort',
    url: 'http://localhost:4280',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
