import type { Brand } from './brand';
import { domainError, type DomainError } from './domain-error';
import { err, ok, type Result } from './result';

/** A URL path segment such as `sigiriya-at-dawn`: lowercase ASCII words joined by single hyphens. */
export type Slug = Brand<string, 'Slug'>;

export type SlugError = DomainError<'slug.empty' | 'slug.too_long' | 'slug.invalid'>;

export const SLUG_MAX_LENGTH = 80;

// Character class only, so there is no nested quantifier to backtrack on.
const SLUG_CHARACTERS = /^[a-z0-9-]+$/;

function hasValidShape(value: string): boolean {
  return (
    SLUG_CHARACTERS.test(value) &&
    !value.startsWith('-') &&
    !value.endsWith('-') &&
    !value.includes('--')
  );
}

export function parseSlug(raw: string): Result<Slug, SlugError> {
  if (raw.length === 0) {
    return err(domainError('slug.empty', 'A slug is required.'));
  }
  if (raw.length > SLUG_MAX_LENGTH) {
    return err(
      domainError('slug.too_long', `Slugs are at most ${String(SLUG_MAX_LENGTH)} characters.`),
    );
  }
  if (!hasValidShape(raw)) {
    return err(
      domainError(
        'slug.invalid',
        'Use lowercase letters, digits and single hyphens, with no hyphen at either end.',
      ),
    );
  }
  // eslint-disable-next-line no-restricted-syntax -- smart constructor: the one place a string becomes a Slug
  return ok(raw as Slug);
}
