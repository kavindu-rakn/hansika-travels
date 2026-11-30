import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

/**
 * Tests that must run inside workerd with real bindings: the D1 repository contracts
 * (AGENTS.md §10.4). Bindings and the compatibility date come from wrangler.jsonc; the database is
 * a throwaway local D1 built from the committed migrations in drizzle/.
 */
export default defineConfig(async () => {
  const migrations = await readD1Migrations({
    projectPath: import.meta.dirname,
    migrationsDir: 'drizzle',
  });
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
      }),
    ],
    test: {
      include: ['tests/contract/**/*.workers.test.ts'],
      setupFiles: ['tests/contract/apply-migrations.ts'],
    },
  };
});
