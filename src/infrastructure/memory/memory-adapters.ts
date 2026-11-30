import type {
  AddEnquiryOutcome,
  EnquiryRepository,
} from '../../application/ports/enquiry-repository';
import type { RateDecision, RateLimiter, RateRule } from '../../application/ports/guards';
import type { Enquiry } from '../../domain/enquiry/enquiry';
import { windowFor } from '../db/d1-rate-limiter';

/**
 * In-memory adapters with the same contract as the D1 ones (tests/contract checks both). Used by
 * unit and integration tests; never wired into the Worker.
 */

export interface MemoryEnquiryRepository extends EnquiryRepository {
  readonly saved: readonly Enquiry[];
}

export function memoryEnquiryRepository(): MemoryEnquiryRepository {
  const byKey = new Map<string, Enquiry>();
  const saved: Enquiry[] = [];
  return {
    saved,
    add(enquiry: Enquiry, idempotencyKey: string): Promise<AddEnquiryOutcome> {
      const earlier = byKey.get(idempotencyKey);
      if (earlier !== undefined)
        return Promise.resolve({ kind: 'duplicate', reference: earlier.reference });
      if (saved.some((existing) => existing.reference === enquiry.reference)) {
        return Promise.resolve({ kind: 'reference_taken' });
      }
      byKey.set(idempotencyKey, enquiry);
      saved.push(enquiry);
      return Promise.resolve({ kind: 'created' });
    },
    countReceivedSince(since: number): Promise<number> {
      return Promise.resolve(saved.filter((enquiry) => enquiry.receivedAt >= since).length);
    },
  };
}

export function memoryRateLimiter(): RateLimiter {
  const counts = new Map<string, number>();
  return {
    hit(key: string, rule: RateRule, now: number): Promise<RateDecision> {
      const { start, secondsLeft } = windowFor(rule, now);
      const id = `${rule.name}:${key}:${String(start)}`;
      // Like the D1 adapter, stop counting one past the limit.
      const hits = Math.min((counts.get(id) ?? 0) + 1, rule.limit + 1);
      counts.set(id, hits);
      return Promise.resolve(
        hits <= rule.limit
          ? { allowed: true, retryAfterSeconds: 0 }
          : { allowed: false, retryAfterSeconds: secondsLeft },
      );
    },
  };
}
