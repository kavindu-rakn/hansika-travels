import type { KeyedHash, Randomness } from '../../application/ports/guards';

/** Randomness from the platform CSPRNG (Web Crypto, available in Workers and Node). */
export const webRandomness: Randomness = {
  uuid: () => crypto.randomUUID(),
  bytes: (count) => crypto.getRandomValues(new Uint8Array(count)),
};

const toHex = (buffer: ArrayBuffer): string =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * HMAC-SHA-256 with a server secret. Used to key rate limits by visitor without storing their IP
 * address: without the secret, the stored value cannot be turned back into an address.
 */
export function hmacHash(secret: string): KeyedHash {
  const key = crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return {
    async hash(value: string): Promise<string> {
      const signature = await crypto.subtle.sign(
        'HMAC',
        await key,
        new TextEncoder().encode(value),
      );
      return toHex(signature).slice(0, 32);
    },
  };
}
