// Playwright config for the pack check (ART-14): builds the app with the dev pack OFF (so only the packs
// in public/packs exist) and serves it on port 4391 (PW_PACK_PORT overrides). Headless. Never 4173 or 5173.
//   npx playwright test -c assets-src/pipelines/tools/playwright.pack.config.ts
// Without Chrome installed as a channel, set PW_PACK_CHANNEL=chromium for the bundled browser.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PW_PACK_PORT ?? 4391);
const channel = process.env.PW_PACK_CHANNEL ?? 'chrome';

export default defineConfig({
  testDir: '../../../tests/e2e',
  testMatch: 'art-pack.spec.ts',
  outputDir: '../../../test-results/art-pack',
  timeout: 150_000,
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, headless: true, screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'pack',
      use: { ...devices['Desktop Chrome'], ...(channel === 'chromium' ? {} : { channel }) },
    },
  ],
  webServer: {
    command: `npx vite build --outDir dist-art14 --emptyOutDir --bypass-lock && npx vite preview --outDir dist-art14 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: { ARC_DEV_PACK: '0' },
    cwd: '../../..',
  },
});
