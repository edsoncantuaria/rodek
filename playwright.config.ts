import { defineConfig, devices } from '@playwright/test';

const PORT = 8862;
export const RELAY_PORT = 8793;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'pt-BR',
  },
  webServer: {
    command: `npm run e2e:prepare && npx wrangler dev --local --port ${PORT} --persist-to .wrangler/e2e --var SMTP_HOST:127.0.0.1 --var SMTP_PORT:${RELAY_PORT} --var SMTP_USER:e2e --var SMTP_PASS:e2e-pass --var SMTP_FROM:no-reply@ronda.test --var APP_URL:http://127.0.0.1:${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
