import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { d1EnquiryRepository } from '../../src/infrastructure/db/d1-enquiry-repository';
import { d1RateLimiter } from '../../src/infrastructure/db/d1-rate-limiter';
import { enquiries, rateLimitWindows } from '../../src/infrastructure/db/schema';
import { enquiryRepositoryContract } from './enquiry-repository.contract';
import { rateLimiterContract } from './rate-limiter.contract';

// The real adapters, inside workerd against a local D1 built from the committed migrations
// (see vitest.workers.config.ts and apply-migrations.ts).

async function emptyTables(): Promise<void> {
  const db = drizzle(env.DB);
  await db.batch([db.delete(enquiries), db.delete(rateLimitWindows)]);
}

enquiryRepositoryContract('D1', async () => {
  await emptyTables();
  return d1EnquiryRepository(env.DB);
});

rateLimiterContract('D1', async () => {
  await emptyTables();
  return d1RateLimiter(env.DB);
});
