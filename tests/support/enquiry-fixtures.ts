import type { EnquiryDraft } from '../../src/domain/enquiry/enquiry';
import { PLACE_IDS } from '../../src/domain/journey/places';

/** 29 November 2026, 10:00 UTC: "now" for every enquiry test. */
export const NOW = Date.UTC(2026, 10, 29, 10);

export const KNOWN_PLACES = PLACE_IDS;

/** A draft that passes every rule. Tests change one thing at a time. */
export function validDraft(overrides: Partial<EnquiryDraft> = {}): EnquiryDraft {
  return {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '+44 7700 900 123',
    preferredContact: 'email',
    consent: true,
    places: ['kandy', 'ella'],
    dates: { kind: 'fixed', arrive: '2027-02-10', leave: '2027-02-20' },
    adults: 2,
    children: 1,
    interests: ['trains', 'food'],
    message: 'We love slow mornings.',
    ...overrides,
  };
}

/** The JSON a browser sends to POST /api/enquiries for `validDraft()`. */
export function validRequestBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    idempotencyKey: '7d9f1c4e-2b3a-4c5d-8e6f-0a1b2c3d4e5f',
    humanToken: 'XXXX.DUMMY.TOKEN.XXXX',
    website: '',
    fillMs: 45_000,
    trip: {
      places: ['kandy', 'ella'],
      dates: { kind: 'fixed', arrive: '2027-02-10', leave: '2027-02-20' },
      adults: 2,
      children: 1,
      interests: ['trains', 'food'],
      message: 'We love slow mornings.',
    },
    contact: {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '+44 7700 900 123',
      preferredContact: 'email',
      consent: true,
    },
    ...overrides,
  };
}
