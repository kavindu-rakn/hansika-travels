import type { Enquiry } from '../../domain/enquiry/enquiry';

export type AddEnquiryOutcome =
  | { readonly kind: 'created' }
  /** The same submission arrived before (a double click or a retry): its reference is returned. */
  | { readonly kind: 'duplicate'; readonly reference: string }
  /** Another enquiry already has this reference. The caller picks a new one and tries again. */
  | { readonly kind: 'reference_taken' }
  /** This repository keeps nothing (the public demo, ADR-0024). The visitor is told so. */
  | { readonly kind: 'not_kept' };

/**
 * Where enquiries are kept. Implemented by the D1 adapter and an in-memory fake (same contract),
 * and by the demo repository, which keeps nothing and says so.
 */
export interface EnquiryRepository {
  /**
   * Saves a new enquiry, at most once per idempotency key. A repeat with a key that was already
   * used returns the first enquiry's reference instead of creating a second one.
   */
  add(enquiry: Enquiry, idempotencyKey: string): Promise<AddEnquiryOutcome>;
  /** How many enquiries arrived at or after `since` (epoch ms). Feeds the daily quota breaker. */
  countReceivedSince(since: number): Promise<number>;
}
