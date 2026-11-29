import * as z from 'zod';
import type { Brand } from './brand';
import { domainError, type DomainError } from './domain-error';
import { err, ok, type Result } from './result';

/** A trimmed, NFC-normalised address that passed validation. */
export type Email = Brand<string, 'Email'>;

export type EmailError = DomainError<'email.empty' | 'email.too_long' | 'email.invalid'>;

/** RFC 5321 caps a forward path at 256 octets including the angle brackets. */
export const EMAIL_MAX_LENGTH = 254;

const emailFormat = z.email();

export function parseEmail(raw: string): Result<Email, EmailError> {
  const value = raw.normalize('NFC').trim();
  if (value.length === 0) {
    return err(domainError('email.empty', 'An email address is required.'));
  }
  if (value.length > EMAIL_MAX_LENGTH) {
    return err(
      domainError(
        'email.too_long',
        `Email addresses are at most ${String(EMAIL_MAX_LENGTH)} characters.`,
      ),
    );
  }
  if (!emailFormat.safeParse(value).success) {
    return err(domainError('email.invalid', 'That does not look like an email address.'));
  }
  // eslint-disable-next-line no-restricted-syntax -- smart constructor: the one place a string becomes an Email
  return ok(value as Email);
}
