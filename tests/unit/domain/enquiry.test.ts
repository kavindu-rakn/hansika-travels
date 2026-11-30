import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEnquiry, LIMITS, type EnquiryDraft } from '../../../src/domain/enquiry/enquiry';
import {
  REFERENCE_ALPHABET,
  REFERENCE_LENGTH,
  referenceFrom,
} from '../../../src/domain/enquiry/reference';
import { parseTravelDates } from '../../../src/domain/enquiry/travel-dates';
import { hostileString } from '../../support/arbitraries';
import { KNOWN_PLACES, NOW, validDraft } from '../../support/enquiry-fixtures';

const context = { id: 'id-1', reference: 'HT-ACDEFG', now: NOW, knownPlaces: KNOWN_PLACES };

function issuesOf(draft: EnquiryDraft): string[] {
  const result = createEnquiry(draft, context);
  return result.ok ? [] : result.error.issues.map((issue) => `${issue.field}:${issue.reason}`);
}

describe('createEnquiry', () => {
  it('accepts a complete draft and normalises it', () => {
    const result = createEnquiry(
      validDraft({ name: '  Ada   Lovelace ', phone: '+44 (7700) 900-123' }),
      context,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      id: 'id-1',
      reference: 'HT-ACDEFG',
      status: 'new',
      receivedAt: NOW,
      contact: { name: 'Ada Lovelace', phone: '+447700900123', preferredContact: 'email' },
      trip: { places: ['kandy', 'ella'], party: { adults: 2, children: 1 } },
    });
    expect(result.value.trip.dates).toEqual({
      kind: 'fixed',
      arrive: '2027-02-10',
      leave: '2027-02-20',
      nights: 10,
    });
    // Interests come back in the site's own order, whatever order they arrived in.
    expect(result.value.trip.interests).toEqual(['food', 'trains']);
  });

  it.each<[string, Partial<EnquiryDraft>, string]>([
    ['empty name', { name: '   ' }, 'name:required'],
    ['long name', { name: 'a'.repeat(LIMITS.nameLength + 1) }, 'name:too_long'],
    ['control characters in a name', { name: 'Ada\u0000Lovelace' }, 'name:invalid_characters'],
    ['missing email', { email: '' }, 'email:empty'],
    ['bad email', { email: 'not-an-email' }, 'email:invalid'],
    ['local phone number', { phone: '0771234567' }, 'phone:not_international'],
    [
      'WhatsApp without a number',
      { preferredContact: 'whatsapp', phone: null },
      'preferredContact:needs_phone',
    ],
    ['no consent', { consent: false }, 'consent:required'],
    ['unknown place', { places: ['atlantis'] }, 'places:unknown'],
    ['repeated place', { places: ['kandy', 'kandy'] }, 'places:repeated'],
    [
      'too many places',
      { places: Array.from({ length: 17 }, (_, i) => `p${String(i)}`) },
      'places:too_many',
    ],
    ['no adults', { adults: 0 }, 'party:out_of_range'],
    ['too many children', { children: 21 }, 'party:out_of_range'],
    ['half a person', { adults: 1.5 }, 'party:out_of_range'],
    ['unknown interest', { interests: ['skydiving'] }, 'interests:unknown'],
    ['repeated interest', { interests: ['food', 'food'] }, 'interests:repeated'],
    ['long message', { message: 'x'.repeat(LIMITS.messageLength + 1) }, 'message:too_long'],
    ['control characters in a message', { message: 'hi\u0007there' }, 'message:invalid_characters'],
  ])('refuses %s', (_label, overrides, expected) => {
    expect(issuesOf(validDraft(overrides))).toContain(expected);
  });

  it('keeps line breaks in a message and treats blanks as "no message"', () => {
    const multiLine = createEnquiry(validDraft({ message: 'Line one\r\nLine two' }), context);
    expect(multiLine.ok && multiLine.value.trip.message).toBe('Line one\nLine two');
    const blank = createEnquiry(validDraft({ message: '   ', phone: '  ' }), context);
    expect(blank.ok && blank.value.trip.message).toBeNull();
    expect(blank.ok && blank.value.contact.phone).toBeNull();
  });

  it('refuses bidi controls that disguise text, but keeps the joiners some scripts need', () => {
    // Built from code points so no invisible character sits in this file.
    const override = String.fromCodePoint(0x202e);
    const isolate = String.fromCodePoint(0x2066);
    const joiner = String.fromCodePoint(0x200d);
    expect(issuesOf(validDraft({ name: `Ada${override}ecalevoL` }))).toContain(
      'name:invalid_characters',
    );
    expect(issuesOf(validDraft({ message: `See you ${isolate}soon` }))).toContain(
      'message:invalid_characters',
    );
    expect(issuesOf(validDraft({ name: `Shri${joiner}ya` }))).toEqual([]);
  });

  it('allows WhatsApp when a number is given, and an empty list of places', () => {
    expect(issuesOf(validDraft({ preferredContact: 'whatsapp', places: [] }))).toEqual([]);
  });

  it('reports every problem at once', () => {
    const issues = issuesOf(validDraft({ name: '', email: 'x', consent: false, adults: 0 }));
    expect(issues).toEqual(
      expect.arrayContaining([
        'name:required',
        'email:invalid',
        'consent:required',
        'party:out_of_range',
      ]),
    );
  });

  it('never throws on hostile text, and anything it accepts is clean', () => {
    fc.assert(
      fc.property(hostileString(), hostileString(), (name, message) => {
        const result = createEnquiry(validDraft({ name, message }), context);
        if (!result.ok) return;
        expect(result.value.contact.name.length).toBeLessThanOrEqual(LIMITS.nameLength);
        expect(result.value.contact.name).not.toMatch(/\p{Cc}/u);
        expect(result.value.trip.message?.length ?? 0).toBeLessThanOrEqual(LIMITS.messageLength);
      }),
    );
  });
});

describe('parseTravelDates', () => {
  const fixed = (arrive: string, leave: string) =>
    parseTravelDates({ kind: 'fixed', arrive, leave }, NOW);
  const flexible = (month: string, nights: number) =>
    parseTravelDates({ kind: 'flexible', month, nights }, NOW);

  it.each([
    ['2026-11-28', '2026-12-05', true], // a day behind UTC is allowed
    ['2026-11-27', '2026-12-05', false],
    ['2026-12-01', '2026-12-01', false],
    ['2026-12-01', '2026-11-30', false],
    ['2026-12-01', '2027-01-30', true], // 60 nights
    ['2026-12-01', '2027-01-31', false], // 61 nights
    ['2028-11-28', '2028-12-01', true], // exactly 730 days ahead (2028 is a leap year)
    ['2028-11-29', '2028-12-01', false], // 731 days ahead
    ['2027-02-30', '2027-03-05', false], // not a real date
    ['10/02/2027', '2027-03-05', false],
  ])('fixed %s to %s is %s', (arrive, leave, accepted) => {
    expect(fixed(arrive, leave).ok).toBe(accepted);
  });

  it('explains why fixed dates were refused', () => {
    expect(fixed('2026-01-01', '2026-01-05')).toEqual({ ok: false, error: 'in_the_past' });
    expect(fixed('2026-12-05', '2026-12-01')).toEqual({ ok: false, error: 'leave_before_arrive' });
    expect(fixed('2026-12-01', '2027-03-01')).toEqual({ ok: false, error: 'too_long' });
    expect(fixed('2030-01-01', '2030-01-05')).toEqual({ ok: false, error: 'too_far_ahead' });
    expect(fixed('nope', '2030-01-05')).toEqual({ ok: false, error: 'not_a_date' });
  });

  it.each([
    ['2026-11', 10, true], // this month
    ['2026-10', 10, false],
    ['2028-11', 10, true], // 24 months ahead
    ['2028-12', 10, false],
    ['2027-13', 10, false],
    ['2027-03', 0, false],
    ['2027-03', 61, false],
    ['2027-03', 2.5, false],
  ])('flexible %s for %d nights is %s', (month, nights, accepted) => {
    expect(flexible(month, nights).ok).toBe(accepted);
  });

  it('explains why flexible dates were refused', () => {
    expect(flexible('2026-01', 5)).toEqual({ ok: false, error: 'in_the_past' });
    expect(flexible('2030-01', 5)).toEqual({ ok: false, error: 'too_far_ahead' });
    expect(flexible('March', 5)).toEqual({ ok: false, error: 'not_a_month' });
    expect(flexible('2027-03', 0)).toEqual({ ok: false, error: 'nights_out_of_range' });
  });
});

describe('referenceFrom', () => {
  it('builds prefix-plus-six from the unambiguous alphabet', () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 16, maxLength: 16 }), (bytes) => {
        const reference = referenceFrom('HT', bytes);
        if (reference === undefined) return;
        expect(reference).toMatch(
          new RegExp(`^HT-[${REFERENCE_ALPHABET}]{${String(REFERENCE_LENGTH)}}$`),
        );
      }),
    );
  });

  it('skips bytes that would bias the alphabet, and gives up when they run out', () => {
    expect(referenceFrom('HT', new Uint8Array([250, 251, 0, 1, 2, 3, 4, 5]))).toBe('HT-ACDEFG');
    expect(referenceFrom('HT', new Uint8Array([255, 255, 255, 0, 1]))).toBeUndefined();
  });
});
