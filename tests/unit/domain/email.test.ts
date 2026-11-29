import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EMAIL_MAX_LENGTH, parseEmail } from '../../../src/domain/shared/email';
import { hostileString } from '../../support/arbitraries';

describe('parseEmail', () => {
  it.each(['ayubowan@example.com', 'first.last+tours@example.co.uk', '  padded@example.com  '])(
    'accepts %j',
    (raw) => {
      const result = parseEmail(raw);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toBe(raw.trim());
    },
  );

  it.each([
    ['', 'email.empty'],
    ['   ', 'email.empty'],
    ['not-an-email', 'email.invalid'],
    ['two@@example.com', 'email.invalid'],
    ['<script>@example.com', 'email.invalid'],
    [`${'a'.repeat(EMAIL_MAX_LENGTH)}@example.com`, 'email.too_long'],
  ])('rejects %j with %s', (raw, code) => {
    const result = parseEmail(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it('never throws, whatever it is given', () => {
    fc.assert(
      fc.property(hostileString(), (raw) => {
        expect(() => parseEmail(raw)).not.toThrow();
      }),
    );
  });

  it('is idempotent: parsing an accepted address again gives the same address', () => {
    fc.assert(
      fc.property(fc.emailAddress(), (raw) => {
        const first = parseEmail(raw);
        if (!first.ok) return;
        const second = parseEmail(first.value);
        expect(second).toEqual(first);
      }),
    );
  });

  it('never accepts anything longer than the limit', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: EMAIL_MAX_LENGTH + 1, maxLength: EMAIL_MAX_LENGTH + 50 }),
        (raw) => {
          const result = parseEmail(`${raw.replace(/\s/g, 'x')}@example.com`);
          expect(result.ok).toBe(false);
        },
      ),
    );
  });
});
