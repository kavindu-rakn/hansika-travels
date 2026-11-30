import { describe, expect, it } from 'vitest';
import { createEnquiry } from '../../../src/domain/enquiry/enquiry';
import { demoEnquiryRepository } from '../../../src/infrastructure/demo/demo-enquiry-repository';
import { KNOWN_PLACES, NOW, validDraft } from '../../support/enquiry-fixtures';

describe('demoEnquiryRepository', () => {
  const created = createEnquiry(validDraft(), {
    id: '00000000-0000-4000-8000-000000000002',
    reference: 'HT-ACDEFG',
    now: NOW,
    knownPlaces: KNOWN_PLACES,
  });
  if (!created.ok) throw new Error('The fixture draft should be valid.');
  const enquiry = created.value;

  it('keeps nothing, every time, and says so', async () => {
    const repository = demoEnquiryRepository();
    await expect(repository.add(enquiry, 'key-1')).resolves.toEqual({ kind: 'not_kept' });
    await expect(repository.add(enquiry, 'key-1')).resolves.toEqual({ kind: 'not_kept' });
    await expect(repository.countReceivedSince(0)).resolves.toBe(0);
  });
});
