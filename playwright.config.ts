import { defineConfig, devices } from '@playwright/test';

/** Clicks through the built app on a phone-sized screen. */
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  reporter: 'list',
  timeout: 20_000,
  use: { ...devices['Pixel 7'], actionTimeout: 4000, trace: 'retain-on-failure' },
});
