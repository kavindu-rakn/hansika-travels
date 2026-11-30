import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CALLING_CODES } from '../../../src/ui/content/calling-codes';
import {
  callingCodeOptions,
  internationalNumber,
  resolveCountry,
} from '../../../src/ui/scripts/international-phone';

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const options = callingCodeOptions((region) => names.of(region));
const label = (start: string): string =>
  options.find((option) => option.label.startsWith(start))?.label ?? '';

describe('the calling code list', () => {
  it('covers every region once, with a plausible code and national prefix', () => {
    const regions = CALLING_CODES.map(([region]) => region);
    expect(new Set(regions).size).toBe(regions.length);
    expect(regions.length).toBeGreaterThanOrEqual(240);
    for (const [region, code, prefix] of CALLING_CODES) {
      expect(region).toMatch(/^[A-Z]{2}$/);
      expect(code).toMatch(/^[1-9]\d{0,2}$/);
      expect(prefix).toMatch(/^\d{0,4}$/);
    }
  });

  it('names every entry in English and sorts the list by name', () => {
    expect(options.find((option) => option.code === '94')?.label).toBe('Sri Lanka (+94)');
    expect(options.filter((option) => /^[A-Z]{2} \(/.test(option.label))).toEqual([]);
    const labels = options.map((option) => option.label);
    expect(labels).toEqual([...labels].sort(new Intl.Collator('en').compare));
  });
});

describe('resolveCountry', () => {
  it('accepts a picked entry, a typed code, or the start of one name', () => {
    expect(resolveCountry('Sri Lanka (+94)', options)?.code).toBe('94');
    expect(resolveCountry('  sri lanka (+94) ', options)?.code).toBe('94');
    expect(resolveCountry('+94', options)?.code).toBe('94');
    expect(resolveCountry('(+ 44)', options)?.code).toBe('44');
    expect(resolveCountry('94', options)?.code).toBe('94');
    expect(resolveCountry('sri l', options)?.code).toBe('94');
  });

  it('refuses nothing, unknown codes and names that match several countries', () => {
    expect(resolveCountry('', options)).toBeUndefined();
    expect(resolveCountry('+999', options)).toBeUndefined();
    expect(resolveCountry('United', options)).toBeUndefined();
    expect(resolveCountry('Atlantis', options)).toBeUndefined();
  });
});

describe('internationalNumber', () => {
  it('puts the country code in front and drops the national prefix', () => {
    expect(internationalNumber(label('Sri Lanka'), '077 123 4567', options)).toEqual({
      ok: true,
      value: '+94771234567',
      shown: '+94 771234567',
    });
    expect(internationalNumber(label('United Kingdom'), '07700 900123', options)).toMatchObject({
      value: '+447700900123',
    });
  });

  it('keeps a leading 0 where it is part of the number (Italy has no national prefix)', () => {
    expect(internationalNumber(label('Italy'), '06 1234 5678', options)).toMatchObject({
      value: '+390612345678',
    });
  });

  it('takes a number that is already international as it is, whatever the country says', () => {
    for (const typed of ['+44 7700 900123', '0044 7700 900123']) {
      expect(internationalNumber('', typed, options)).toMatchObject({ value: '+447700900123' });
      expect(internationalNumber(label('Sri Lanka'), typed, options)).toMatchObject({
        value: '+447700900123',
      });
    }
  });

  it('asks for the country when a local number comes without one', () => {
    expect(internationalNumber('', '077 123 4567', options)).toEqual({
      ok: false,
      reason: 'needs_country',
    });
    expect(internationalNumber('United', '077 123 4567', options)).toEqual({
      ok: false,
      reason: 'needs_country',
    });
  });

  it('says when the result cannot be a phone number, and is empty when nothing was typed', () => {
    expect(internationalNumber(label('Sri Lanka'), '12', options)).toEqual({
      ok: false,
      reason: 'not_international',
    });
    expect(internationalNumber('', '+12 abc', options)).toMatchObject({ ok: false });
    expect(internationalNumber(label('Sri Lanka'), '   ', options)).toEqual({
      ok: true,
      value: null,
      shown: null,
    });
  });

  it('only ever produces E.164 numbers, whatever is typed', () => {
    fc.assert(
      fc.property(fc.string(), fc.string({ maxLength: 30 }), (country, typed) => {
        const result = internationalNumber(country, typed, options);
        if (result.ok && result.value !== null) expect(result.value).toMatch(/^\+[1-9]\d{6,14}$/);
      }),
    );
  });
});
