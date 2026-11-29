import { defineConfig } from 'drizzle-kit';

/**
 * Generates SQL migrations from the schema (`pnpm db:generate`) into `drizzle/`, where Wrangler
 * applies them (`pnpm db:migrate:local`, and `wrangler d1 migrations apply DB --remote` at deploy).
 * Generating needs no database connection or credentials.
 */
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/infrastructure/db/schema.ts',
  out: './drizzle',
});
