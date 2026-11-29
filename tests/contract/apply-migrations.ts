import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

// Builds the test database from the same migrations production uses. Safe to run repeatedly:
// already-applied migrations are skipped.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
