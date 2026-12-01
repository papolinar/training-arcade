import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    serviceWorkers: 'allow',
  },
  webServer: {
    command: `node scripts/serve.mjs dist ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'ipad', use: { ...devices['iPad Pro 11'] } },
    { name: 'ipad-landscape', use: { ...devices['iPad Pro 11 landscape'] } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
  ],
});
