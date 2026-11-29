import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseSlug, SLUG_MAX_LENGTH } from '../../../src/domain/shared/slug';
import { hostileString } from '../../support/arbitraries';

const word = fc.stringMatching(/^[a-z0-9]{1,10}$/);

describe('parseSlug', () => {
  it.each(['sigiriya', 'sigiriya-at-dawn', 'day-trip-2'])('accepts %j', (raw) => {
    expect(parseSlug(raw).ok).toBe(true);
  });

  it.each([
    ['', 'slug.empty'],
    ['Sigiriya', 'slug.invalid'],
    ['-leading', 'slug.invalid'],
    ['trailing-', 'slug.invalid'],
    ['double--hyphen', 'slug.invalid'],
    ['has space', 'slug.invalid'],
    ['../etc/passwd', 'slug.invalid'],
    ['kandy%2F', 'slug.invalid'],
    ['a'.repeat(SLUG_MAX_LENGTH + 1), 'slug.too_long'],
  ])('rejects %j with %s', (raw, code) => {
    const result = parseSlug(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it('accepts any lowercase words joined by single hyphens', () => {
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 6 }), (words) => {
        const slug = words.join('-');
        expect(parseSlug(slug).ok).toBe(slug.length <= SLUG_MAX_LENGTH);
      }),
    );
  });

  it('never throws, and anything it accepts is URL-safe as is', () => {
    fc.assert(
      fc.property(hostileString(), (raw) => {
        const result = parseSlug(raw);
        if (result.ok) expect(encodeURIComponent(result.value)).toBe(result.value);
      }),
    );
  });
});
