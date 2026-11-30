import { describe, expect, it } from 'vitest';
import { hmacHash, webRandomness } from '../../../src/infrastructure/crypto/web-crypto';

describe('webRandomness', () => {
  it('returns v4 UUIDs and the number of bytes asked for', () => {
    expect(webRandomness.uuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(webRandomness.bytes(16)).toHaveLength(16);
    expect(webRandomness.uuid()).not.toBe(webRandomness.uuid());
  });
});

describe('hmacHash', () => {
  const secret = 'a'.repeat(32);

  it('is stable for one secret and short hex', async () => {
    const hasher = hmacHash(secret);
    const first = await hasher.hash('203.0.113.9');
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(await hasher.hash('203.0.113.9')).toBe(first);
  });

  it('matches a known HMAC-SHA-256 value', async () => {
    // RFC 4231 test case 2: key "Jefe", data "what do ya want for nothing?".
    expect(await hmacHash('Jefe').hash('what do ya want for nothing?')).toBe(
      '5bdcc146bf60754e6a042426089575c7',
    );
  });

  it('gives different results for different addresses and different secrets', async () => {
    const hasher = hmacHash(secret);
    expect(await hasher.hash('203.0.113.9')).not.toBe(await hasher.hash('203.0.113.10'));
    expect(await hmacHash('b'.repeat(32)).hash('203.0.113.9')).not.toBe(
      await hasher.hash('203.0.113.9'),
    );
  });

  it('never contains the address it was given', async () => {
    expect(await hmacHash(secret).hash('203.0.113.9')).not.toContain('203');
  });
});
