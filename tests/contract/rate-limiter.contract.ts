import { describe, expect, it } from 'vitest';
import type { RateLimiter, RateRule } from '../../src/application/ports/guards';

const RULE: RateRule = { name: 'test-burst', limit: 3, windowSeconds: 60 };
// 10:00:15 UTC: 15 seconds into a 60-second window.
const NOW = Date.UTC(2026, 10, 29, 10, 0, 15);

/** What every RateLimiter must do: strict fixed windows per key and per rule (AGENTS.md §11.7). */
export function rateLimiterContract(name: string, fresh: () => Promise<RateLimiter>): void {
  describe(`RateLimiter contract: ${name}`, () => {
    it('allows up to the limit, then refuses until the window ends', async () => {
      const limiter = await fresh();
      for (let hit = 1; hit <= RULE.limit; hit++) {
        expect(await limiter.hit('visitor', RULE, NOW)).toEqual({
          allowed: true,
          retryAfterSeconds: 0,
        });
      }
      expect(await limiter.hit('visitor', RULE, NOW)).toEqual({
        allowed: false,
        retryAfterSeconds: 45,
      });
    });

    it('starts afresh in the next window', async () => {
      const limiter = await fresh();
      for (let hit = 0; hit <= RULE.limit; hit++) await limiter.hit('visitor', RULE, NOW);
      expect((await limiter.hit('visitor', RULE, NOW + 45_000)).allowed).toBe(true);
    });

    it('counts each visitor and each rule separately', async () => {
      const limiter = await fresh();
      for (let hit = 0; hit < RULE.limit; hit++) await limiter.hit('visitor-a', RULE, NOW);
      expect((await limiter.hit('visitor-b', RULE, NOW)).allowed).toBe(true);
      const other = { ...RULE, name: 'test-daily' };
      expect((await limiter.hit('visitor-a', other, NOW)).allowed).toBe(true);
    });

    it('does not lose hits that arrive at the same moment', async () => {
      const limiter = await fresh();
      const decisions = await Promise.all(
        Array.from({ length: RULE.limit + 2 }, () => limiter.hit('visitor', RULE, NOW)),
      );
      expect(decisions.filter((decision) => decision.allowed)).toHaveLength(RULE.limit);
    });
  });
}
