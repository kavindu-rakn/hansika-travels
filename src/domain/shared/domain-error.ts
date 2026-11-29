/**
 * An expected, typed failure. `code` is stable and machine-readable (used by mappers and tests);
 * `message` is a plain-English explanation for logs and developers, never shown raw to visitors.
 */
export interface DomainError<Code extends string = string> {
  readonly code: Code;
  readonly message: string;
}

export function domainError<Code extends string>(code: Code, message: string): DomainError<Code> {
  return { code, message };
}
