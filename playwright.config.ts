import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = 4317;
const url = `http://localhost:${port}`;

/** Clicks through the built app on a phone-sized screen, against an empty database. */
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  reporter: 'list',
  timeout: 20_000,
  use: { ...devices['Pixel 7'], baseURL: url, actionTimeout: 4000, trace: 'retain-on-failure' },
  webServer: {
    command: 'node dist/server/main.js',
    url: `${url}/health`,
    env: {
      PORT: String(port),
      HOST: '127.0.0.1',
      PUBLIC_URL: url,
      LOG_LEVEL: 'warn',
      DATABASE_PATH: join(mkdtempSync(join(tmpdir(), 'bon-e2e-')), 'bon.db'),
      AUTH: 'none',
      OWNER_NAME: 'Jordan',
    },
  },
});
