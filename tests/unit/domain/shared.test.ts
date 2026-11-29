import { describe, expect, it } from 'vitest';
import { assertNever } from '../../../src/domain/shared/assert-never';
import { domainError } from '../../../src/domain/shared/domain-error';
import { err, ok } from '../../../src/domain/shared/result';

describe('Result', () => {
  it('wraps a success value', () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
  });

  it('wraps an expected failure', () => {
    const failure = domainError('thing.broken', 'It broke.');
    expect(err(failure)).toEqual({
      ok: false,
      error: { code: 'thing.broken', message: 'It broke.' },
    });
  });
});

describe('assertNever', () => {
  it('throws with the unhandled value, so a missed union member fails loudly at runtime too', () => {
    // eslint-disable-next-line no-restricted-syntax -- simulating a value the type system says cannot exist
    expect(() => assertNever('surprise' as never, 'booking kind')).toThrow(
      'Unhandled booking kind: "surprise"',
    );
  });
});
