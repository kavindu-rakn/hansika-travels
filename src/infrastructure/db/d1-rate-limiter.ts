import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { RateDecision, RateLimiter, RateRule } from '../../application/ports/guards';
import { rateLimitWindows } from './schema';

/** The window a moment falls in, and the seconds left until it ends. */
export function windowFor(
  rule: RateRule,
  now: number,
): { readonly start: number; readonly secondsLeft: number } {
  const seconds = Math.floor(now / 1000);
  const start = seconds - (seconds % rule.windowSeconds);
  return { start, secondsLeft: start + rule.windowSeconds - seconds };
}

/**
 * Strict fixed-window counting in D1 (AGENTS.md §11.7). One upsert per hit: the counter is
 * created or incremented atomically and the new count comes back in the same statement.
 */
export function d1RateLimiter(database: D1Database): RateLimiter {
  const db = drizzle(database);
  return {
    async hit(key: string, rule: RateRule, now: number): Promise<RateDecision> {
      const { start, secondsLeft } = windowFor(rule, now);
      const row = await db
        .insert(rateLimitWindows)
        .values({ key: `${rule.name}:${key}`, windowStart: start, count: 1 })
        .onConflictDoUpdate({
          target: [rateLimitWindows.key, rateLimitWindows.windowStart],
          set: { count: sql`${rateLimitWindows.count} + 1` },
        })
        .returning({ count: rateLimitWindows.count })
        .get();
      const hits = row.count;
      return hits <= rule.limit
        ? { allowed: true, retryAfterSeconds: 0 }
        : { allowed: false, retryAfterSeconds: secondsLeft };
    },
  };
}
