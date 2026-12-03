import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const API_PORT = '3101';
const WEB_PORT = '5183';
const origin = `http://localhost:${WEB_PORT}`;
// The same tests against the server setup in Docker, see docs/deploy.md. Test data only.
const { E2E_BASE_URL, E2E_USER = '', E2E_PASSWORD = '' } = process.env;

// The config is read by several processes; the first one creates the database folder.
process.env.E2E_DB ??= path.join(mkdtempSync(path.join(tmpdir(), 'wc-e2e-')), 'e2e.db');

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 30_000,
  use: {
    baseURL: E2E_BASE_URL ?? origin,
    channel: process.env.CI ? undefined : 'chrome',
    locale: 'ru-RU',
    ...(E2E_BASE_URL && {
      ignoreHTTPSErrors: true,
      httpCredentials: { username: E2E_USER, password: E2E_PASSWORD },
    }),
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1360, height: 900 } } },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], channel: process.env.CI ? undefined : 'chrome' },
    },
  ],
  webServer: E2E_BASE_URL
    ? undefined
    : [
        {
          command:
            'pnpm --filter @wc/api exec prisma migrate deploy && pnpm --filter @wc/api start',
          url: `http://127.0.0.1:${API_PORT}/api/v1/health`,
          env: {
            DATABASE_URL: `file:${process.env.E2E_DB}`,
            PORT: API_PORT,
            APP_ORIGIN: origin,
            LOG_LEVEL: 'warn',
          },
        },
        // The built app, so the tests also run while `pnpm dev` is open.
        {
          command: `pnpm build && pnpm preview --port ${WEB_PORT} --strictPort`,
          url: origin,
          env: { API_PORT },
        },
      ],
});
