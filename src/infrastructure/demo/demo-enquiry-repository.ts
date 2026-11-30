import type {
  AddEnquiryOutcome,
  EnquiryRepository,
} from '../../application/ports/enquiry-repository';

/**
 * The public demo's repository (ADR-0024): it keeps nothing. Every enquiry is checked exactly as
 * on the real site (validation, the person check, rate limits), then dropped, and the visitor is
 * told that nothing was sent or saved. A Null Object: the use case needs no "if demo" branches.
 *
 * With nothing kept, nothing counts towards the daily quota either; the per-visitor limits and the
 * person check still stand in front of it.
 */
export function demoEnquiryRepository(): EnquiryRepository {
  return {
    add: (): Promise<AddEnquiryOutcome> => Promise.resolve({ kind: 'not_kept' }),
    countReceivedSince: (): Promise<number> => Promise.resolve(0),
  };
}
