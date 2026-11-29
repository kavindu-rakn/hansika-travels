/**
 * The outcome of an operation that can fail in an expected way (AGENTS.md §10.1).
 *
 * Expected failures (bad input, illegal transitions, missing records) are values, not exceptions,
 * so the compiler makes every caller handle them. Unexpected failures still throw and are caught
 * by the central error mapper.
 */
export type Result<T, E> = Ok<T> | Err<E>;

export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

export function err<E>(error: E): Err<E> {
  return { ok: false, error };
}
