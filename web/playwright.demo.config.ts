import { defineConfig } from '@playwright/test';

// The demonstration without a server, from a folder of plain files. First: npm run build:demo
const site = 'http://localhost:5610/expenseflow/';

export default defineConfig({
  testDir: './e2e/demo',
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [['list']],
  use: {
    baseURL: site,
    channel: 'msedge',
    locale: 'en-GB',
    timezoneId: 'Europe/Vilnius',
    viewport: { width: 1280, height: 800 },
    contextOptions: { reducedMotion: 'reduce' },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  webServer: { command: 'npx vite preview --mode demo --port 5610 --strictPort', url: site, reuseExistingServer: true },
});
