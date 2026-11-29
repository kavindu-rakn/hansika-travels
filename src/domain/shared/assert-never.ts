/**
 * Exhaustiveness guard for discriminated unions (AGENTS.md §10.1).
 *
 * Put it in the `default` branch of a `switch`. If a new union member is added and not handled,
 * the call stops compiling because the argument is no longer `never`.
 */
export function assertNever(value: never, context = 'value'): never {
  throw new Error(`Unhandled ${context}: ${JSON.stringify(value)}`);
}
