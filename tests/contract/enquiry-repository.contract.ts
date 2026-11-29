import { describe, expect, it } from 'vitest';
import type { EnquiryRepository } from '../../src/application/ports/enquiry-repository';
import { createEnquiry, type Enquiry } from '../../src/domain/enquiry/enquiry';
import { KNOWN_PLACES, NOW, validDraft } from '../support/enquiry-fixtures';

function enquiry(id: string, reference: string, receivedAt = NOW): Enquiry {
  const result = createEnquiry(validDraft(), {
    id,
    reference,
    now: receivedAt,
    knownPlaces: KNOWN_PLACES,
  });
  if (!result.ok) throw new Error('fixture draft should be valid');
  return result.value;
}

/**
 * What every EnquiryRepository must do (AGENTS.md §10.4). Run against the in-memory fake and the
 * real D1 adapter, so unit tests that use the fake can trust it.
 */
export function enquiryRepositoryContract(
  name: string,
  fresh: () => Promise<EnquiryRepository>,
): void {
  describe(`EnquiryRepository contract: ${name}`, () => {
    it('stores a new enquiry', async () => {
      const repository = await fresh();
      expect(await repository.add(enquiry('id-1', 'HT-AAAAAA'), 'key-1')).toEqual({
        kind: 'created',
      });
      expect(await repository.countReceivedSince(0)).toBe(1);
    });

    it('answers a repeat of the same submission with the first reference', async () => {
      const repository = await fresh();
      await repository.add(enquiry('id-1', 'HT-AAAAAA'), 'key-1');
      expect(await repository.add(enquiry('id-2', 'HT-CCCCCC'), 'key-1')).toEqual({
        kind: 'duplicate',
        reference: 'HT-AAAAAA',
      });
      expect(await repository.countReceivedSince(0)).toBe(1);
    });

    it('reports a reference clash between two different submissions', async () => {
      const repository = await fresh();
      await repository.add(enquiry('id-1', 'HT-AAAAAA'), 'key-1');
      expect(await repository.add(enquiry('id-2', 'HT-AAAAAA'), 'key-2')).toEqual({
        kind: 'reference_taken',
      });
      expect(await repository.countReceivedSince(0)).toBe(1);
    });

    it('settles concurrent double submits on one stored enquiry', async () => {
      const repository = await fresh();
      const outcomes = await Promise.all([
        repository.add(enquiry('id-1', 'HT-AAAAAA'), 'key-1'),
        repository.add(enquiry('id-2', 'HT-CCCCCC'), 'key-1'),
      ]);
      expect(outcomes.filter((outcome) => outcome.kind === 'created')).toHaveLength(1);
      expect(await repository.countReceivedSince(0)).toBe(1);
    });

    it('counts only enquiries received at or after a moment', async () => {
      const repository = await fresh();
      await repository.add(enquiry('id-1', 'HT-AAAAAA', NOW - 1), 'key-1');
      await repository.add(enquiry('id-2', 'HT-CCCCCC', NOW), 'key-2');
      await repository.add(enquiry('id-3', 'HT-DDDDDD', NOW + 1), 'key-3');
      expect(await repository.countReceivedSince(NOW)).toBe(2);
      expect(await repository.countReceivedSince(NOW + 2)).toBe(0);
    });
  });
}
