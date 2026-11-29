import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  allowedNextStatuses,
  canTransition,
  ENQUIRY_STATUSES,
  type EnquiryStatus,
  transitionEnquiryStatus,
} from '../../../src/domain/enquiry/enquiry-status';

const status = fc.constantFrom(...ENQUIRY_STATUSES);

function reachableFrom(start: EnquiryStatus): Set<EnquiryStatus> {
  const seen = new Set<EnquiryStatus>([start]);
  const queue: EnquiryStatus[] = [start];
  for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
    for (const next of allowedNextStatuses(current)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

describe('enquiry status transitions', () => {
  it.each<[EnquiryStatus, EnquiryStatus]>([
    ['new', 'seen'],
    ['new', 'replied'],
    ['seen', 'replied'],
    ['replied', 'closed'],
    ['closed', 'archived'],
    ['archived', 'new'],
  ])('allows %s → %s', (from, to) => {
    expect(transitionEnquiryStatus(from, to)).toEqual({ ok: true, value: to });
  });

  it.each<[EnquiryStatus, EnquiryStatus]>([
    ['closed', 'new'],
    ['replied', 'new'],
    ['closed', 'replied'],
    ['seen', 'new'],
  ])('refuses %s → %s with a typed error', (from, to) => {
    const result = transitionEnquiryStatus(from, to);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('enquiry.illegal_transition');
  });

  it('agrees with its own transition table for every pair', () => {
    fc.assert(
      fc.property(status, status, (from, to) => {
        const result = transitionEnquiryStatus(from, to);
        expect(result.ok).toBe(canTransition(from, to));
        expect(canTransition(from, to)).toBe(allowedNextStatuses(from).includes(to));
      }),
    );
  });

  it('never "transitions" to the same status (no silent no-op writes)', () => {
    fc.assert(fc.property(status, (current) => !canTransition(current, current)));
  });

  it('can reach every status from new, and archive from anywhere', () => {
    expect(reachableFrom('new')).toEqual(new Set(ENQUIRY_STATUSES));
    for (const current of ENQUIRY_STATUSES.filter((s) => s !== 'archived')) {
      expect(canTransition(current, 'archived')).toBe(true);
    }
  });
});
