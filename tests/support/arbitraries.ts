import fc from 'fast-check';

/**
 * Strings an attacker might send (AGENTS.md §11.10): very long values, odd Unicode, null bytes,
 * HTML, SQL metacharacters and line breaks, mixed with ordinary random text.
 */
export function hostileString(): fc.Arbitrary<string> {
  return fc.oneof(
    fc.string({ unit: 'binary', maxLength: 300 }),
    fc.string({ unit: 'grapheme', maxLength: 300 }),
    fc.constantFrom(
      '\u0000',
      'a\u0000b@example.com',
      '<script>alert(1)</script>',
      '"><img src=x onerror=alert(1)>',
      "'; DROP TABLE enquiries; --",
      '\r\nSet-Cookie: x=1',
      '\u2028\u2029',
      '\u202Egnp.exe',
      'x'.repeat(10_000),
      '=HYPERLINK("https://example.com")',
      'Ａ'.repeat(30),
    ),
  );
}
