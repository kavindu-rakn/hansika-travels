import { defineConfig, devices } from '@playwright/test';

// E2E_PORT lets the tests run beside a dev server that is already on 4321.
const PORT = Number(process.env.E2E_PORT ?? '4321');
const isCI = Boolean(process.env.CI);

// AGENTS.md §14.5: check visual work at 360, 768 and 1440 px.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone-360',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 780 } },
    },
    {
      name: 'tablet-768',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'desktop-1440',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  // Runs the real build in workerd, so headers and prerendered output match production. The local
  // D1 gets the committed migrations first; secrets come from .dev.vars (test keys only).
  webServer: {
    command: `pnpm db:migrate:local && pnpm build && pnpm preview --port ${String(PORT)}`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !isCI,
    timeout: 240_000,
  },
});
