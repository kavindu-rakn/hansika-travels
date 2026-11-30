import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { describe, expect, it } from 'vitest';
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

describe('D1 rate limiter storage', () => {
  it('stops writing once a visitor is over the limit', async () => {
    await emptyTables();
    const limiter = d1RateLimiter(env.DB);
    const rule = { name: 'test-cap', limit: 2, windowSeconds: 60 };
    const now = Date.UTC(2026, 10, 29, 10, 0, 15);
    for (let hit = 0; hit < 8; hit++) await limiter.hit('visitor', rule, now);
    // Refused hits leave the counter where it stopped: one past the limit, not eight.
    const rows = await drizzle(env.DB).select().from(rateLimitWindows).all();
    expect(rows.map((row) => row.count)).toEqual([rule.limit + 1]);
  });
});
