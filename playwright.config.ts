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
    command: `npm run e2e:prepare && npx wrangler dev --local --port ${PORT} --persist-to .wrangler/e2e --var MAIL_RELAY_URL:http://127.0.0.1:${RELAY_PORT}/send --var MAIL_RELAY_SECRET:e2e-secret --var APP_URL:http://127.0.0.1:${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
