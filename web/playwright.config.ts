import { defineConfig } from '@playwright/test';
import { API, VITE_CACHE, WEB, WEB_PORT } from './e2e/ports.ts';

// Browser tests with the real API and a temporary database (Docker is needed).
export default defineConfig({
  testDir: './e2e',
  testIgnore: 'demo/**', // the demonstration without a server has its own settings
  // The tests change the same database, so they run one after another.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  globalSetup: './e2e/global-setup.ts',
  reporter: [['list']],
  use: {
    baseURL: WEB,
    // The installed Edge is used, so there is no separate browser to download.
    channel: 'msedge',
    locale: 'en-GB', // one test switches to Lithuanian itself
    timezoneId: 'Europe/Vilnius',
    viewport: { width: 1280, height: 800 },
    // The money flowing behind the pages stands still: a test browser draws on the processor, and it took half of it
    contextOptions: { reducedMotion: 'reduce' },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000, // a missing button should fail in seconds, not when the whole test runs out of time
  },
  webServer: {
    command: `npm run dev -- --port ${WEB_PORT} --strictPort`,
    url: WEB,
    env: { API_URL: API, VITE_CACHE },
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
