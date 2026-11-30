import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CALLING_CODES } from '../../../src/ui/content/calling-codes';
import {
  callingCodeOptions,
  countryOfNumber,
  fold,
  internationalNumber,
  matchesSearch,
  type CallingCode,
} from '../../../src/ui/scripts/international-phone';

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const options = callingCodeOptions((region) => names.of(region));
const country = (region: string): CallingCode => {
  const found = options.find((option) => option.region === region);
  if (found === undefined) throw new Error(`No entry for ${region}`);
  return found;
};
const found = (query: string): string[] =>
  options.filter((option) => matchesSearch(option, query)).map((option) => option.region);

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

  it('gives every code that several regions share exactly one main region', () => {
    const byCode = Map.groupBy(CALLING_CODES, ([, code]) => code);
    for (const [code, rows] of byCode) {
      const main = rows.filter(([, , , isMain]) => isMain).length;
      expect(main, `+${code}`).toBe(rows.length > 1 ? 1 : 0);
    }
  });

  it('names every entry in English and sorts the list by name', () => {
    expect(country('LK')).toMatchObject({ name: 'Sri Lanka', code: '94', nationalPrefix: '0' });
    expect(options.filter((option) => option.name === option.region)).toEqual([]);
    const shown = options.map((option) => option.name);
    expect(shown).toEqual([...shown].sort(new Intl.Collator('en').compare));
  });
});

describe('matchesSearch', () => {
  it('finds a country by the start of its name or of any word in it', () => {
    expect(found('sri')).toEqual(['LK']);
    expect(found('Sri L')).toEqual(['LK']);
    expect(found('lanka')).toEqual(['LK']);
    expect(found('kingdom')).toEqual(['GB']);
  });

  it('ignores accents and case, and knows a few other names', () => {
    expect(fold('Côte d’Ivoire')).toBe('cote d’ivoire');
    expect(found('cote')).toEqual(['CI']);
    expect(found('ivoire')).toEqual(['CI']);
    expect(found('TURKIYE')).toEqual(['TR']);
    expect(found('turkey')).toEqual(['TR']);
    // Both fit "uk": Ukraine by name, the United Kingdom by its other name.
    expect(found('uk')).toEqual(['UA', 'GB']);
    expect(found('england')).toEqual(['GB']);
    expect(found('usa')).toEqual(['US']);
  });

  it('finds countries by calling code and by region code', () => {
    expect(found('+94')).toEqual(['LK']);
    expect(found('94')).toEqual(['LK']);
    expect(found('+44').sort()).toEqual(['GB', 'GG', 'IM', 'JE']);
    expect(found('lk')).toEqual(['LK']);
  });

  it('shows everything for an empty search and nothing for nonsense', () => {
    expect(found('  ')).toHaveLength(options.length);
    expect(found('atlantis')).toEqual([]);
    expect(found('+999')).toEqual([]);
  });
});

describe('countryOfNumber', () => {
  it('reads the country from a number typed or autofilled with its code', () => {
    expect(countryOfNumber('+94 77 123 4567', options)).toEqual({
      country: country('LK'),
      national: '771234567',
    });
    expect(countryOfNumber('0044 (0)7700 900123', options)).toMatchObject({
      country: { region: 'GB' },
      national: '07700900123',
    });
  });

  it('keeps the picked region when it shares the code, and uses the main one otherwise', () => {
    expect(countryOfNumber('+1 416 555 0100', options, 'CA')?.country.region).toBe('CA');
    expect(countryOfNumber('+1 416 555 0100', options, 'LK')?.country.region).toBe('US');
    expect(countryOfNumber('+44 1481 700000', options)?.country.region).toBe('GB');
  });

  it('leaves alone numbers without a code, and codes nobody has', () => {
    expect(countryOfNumber('077 123 4567', options)).toBeUndefined();
    expect(countryOfNumber('+999 123', options)).toBeUndefined();
    expect(countryOfNumber('+44 abc', options)).toBeUndefined();
  });
});

describe('internationalNumber', () => {
  it('puts the country code in front and drops the national prefix', () => {
    expect(internationalNumber(country('LK'), '077 123 4567')).toEqual({
      ok: true,
      value: '+94771234567',
      shown: '+94 771234567',
    });
    expect(internationalNumber(country('GB'), '07700 900123')).toMatchObject({
      value: '+447700900123',
    });
  });

  it('keeps a leading 0 where it is part of the number (Italy has no national prefix)', () => {
    expect(internationalNumber(country('IT'), '06 1234 5678')).toMatchObject({
      value: '+390612345678',
    });
  });

  it('takes a number that is already international as it is, whatever the country says', () => {
    for (const typed of ['+44 7700 900123', '0044 7700 900123']) {
      expect(internationalNumber(undefined, typed)).toMatchObject({ value: '+447700900123' });
      expect(internationalNumber(country('LK'), typed)).toMatchObject({ value: '+447700900123' });
    }
  });

  it('asks for the country when a local number comes without one', () => {
    expect(internationalNumber(undefined, '077 123 4567')).toEqual({
      ok: false,
      reason: 'needs_country',
    });
  });

  it('says when the result cannot be a phone number, and is empty when nothing was typed', () => {
    expect(internationalNumber(country('LK'), '12')).toEqual({
      ok: false,
      reason: 'not_international',
    });
    expect(internationalNumber(undefined, '+12 abc')).toMatchObject({ ok: false });
    expect(internationalNumber(country('LK'), '   ')).toEqual({
      ok: true,
      value: null,
      shown: null,
    });
  });

  it('only ever produces E.164 numbers, whatever is typed', () => {
    fc.assert(
      fc.property(
        fc.option(fc.constantFrom(...options)),
        fc.string({ maxLength: 30 }),
        (picked, typed) => {
          const result = internationalNumber(picked ?? undefined, typed);
          if (result.ok && result.value !== null) expect(result.value).toMatch(/^\+[1-9]\d{6,14}$/);
        },
      ),
    );
  });

  it('agrees with countryOfNumber: picking the read country and the rest gives the same number', () => {
    fc.assert(
      fc.property(fc.constantFrom(...options), fc.stringMatching(/^[1-9]\d{6,10}$/), (c, rest) => {
        const typed = `+${c.code} ${rest}`;
        const read = countryOfNumber(typed, options, c.region);
        expect(read?.country.region).toBe(c.region);
        if (c.nationalPrefix === '' || !rest.startsWith(c.nationalPrefix))
          expect(internationalNumber(read?.country, read?.national ?? '')).toMatchObject({
            value: internationalNumber(undefined, typed).ok ? typed.replace(' ', '') : undefined,
          });
      }),
    );
  });
});
