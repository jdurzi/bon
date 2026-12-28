import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect } from '@playwright/test';

const freePort = () =>
  new Promise<number>((found) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => found(port));
    });
  });

/** Every test has the built app to itself, with an empty database. */
export const test = base.extend({
  baseURL: async ({ browserName: _ }, use) => {
    const url = `http://localhost:${await freePort()}`;
    const server = spawn('node', ['dist/server/main.js'], {
      stdio: 'inherit',
      env: {
        PATH: process.env.PATH,
        PORT: new URL(url).port,
        HOST: '127.0.0.1',
        PUBLIC_URL: url,
        LOG_LEVEL: 'warn',
        DATABASE_PATH: join(mkdtempSync(join(tmpdir(), 'bon-e2e-')), 'bon.db'),
        AUTH: 'none',
        OWNER_NAME: 'Jordan',
      },
    });
    const isUp = () =>
      fetch(`${url}/health`)
        .then((r) => r.ok)
        .catch(() => false);
    await expect.poll(isUp).toBe(true);
    await use(url);
    const stopped = new Promise((done) => server.once('exit', done));
    server.kill('SIGKILL'); // its database is thrown away
    await stopped;
  },
});
