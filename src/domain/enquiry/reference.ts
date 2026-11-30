/**
 * Human-friendly enquiry references such as "HT-7KQ4MX". They are for reading out over the phone
 * and quoting in messages; they never grant access to anything (AGENTS.md §11.4).
 *
 * The alphabet leaves out letters and digits that are easy to confuse (0/O, 1/I/L, 2/Z, 5/S, 8/B).
 */
export const REFERENCE_ALPHABET = 'ACDEFGHJKMNPQRTUVWXY34679';
export const REFERENCE_LENGTH = 6;
/** Random bytes to pass in: enough that rejection sampling almost never runs short. */
export const REFERENCE_RANDOM_BYTES = 16;

/** The largest multiple of the alphabet size below 256, so every symbol is equally likely. */
const UNBIASED_LIMIT = Math.floor(256 / REFERENCE_ALPHABET.length) * REFERENCE_ALPHABET.length;

/**
 * Builds a reference from random bytes, or returns undefined if the bytes run out (vanishingly
 * unlikely with REFERENCE_RANDOM_BYTES; the caller simply asks again).
 */
export function referenceFrom(prefix: string, bytes: Uint8Array): string | undefined {
  let code = '';
  for (const byte of bytes) {
    if (byte >= UNBIASED_LIMIT) continue;
    code += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length] ?? '';
    if (code.length === REFERENCE_LENGTH) return `${prefix}-${code}`;
  }
  return undefined;
}
