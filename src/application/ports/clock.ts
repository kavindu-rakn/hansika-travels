/**
 * Time source port. Use cases never call `Date.now()` directly, so tests can pin time
 * (AGENTS.md §10.1).
 */
export interface Clock {
  /** Milliseconds since the Unix epoch, UTC. */
  now(): number;
}
