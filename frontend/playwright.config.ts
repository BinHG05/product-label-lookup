import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true,
    channel: 'msedge',
    acceptDownloads: true,
  },
});
