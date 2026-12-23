import { defineConfig } from '@playwright/test';

// Naršyklės testai su tikru API ir laikina duomenų baze (reikia Docker).
export default defineConfig({
  testDir: './e2e',
  // Testai keičia tą pačią duomenų bazę, todėl vykdomi iš eilės.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  globalSetup: './e2e/global-setup.ts',
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    // Naudojama įdiegta Edge, kad nereikėtų atsisiųsti atskiros naršyklės.
    channel: 'msedge',
    locale: 'lt-LT',
    timezoneId: 'Europe/Vilnius',
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000, // a missing button should fail in seconds, not when the whole test runs out of time
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
