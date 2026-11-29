/** The outcome of a bot check such as Cloudflare Turnstile. */
export type HumanCheckOutcome = 'passed' | 'failed' | 'unavailable';

/** Verifies a bot-check token on the server. Tokens are single use. */
export interface HumanCheck {
  verify(token: string, remoteIp: string | null): Promise<HumanCheckOutcome>;
}

export interface RateRule {
  /** Stable name, part of the counter key, for example "enquiry-burst". */
  readonly name: string;
  readonly limit: number;
  readonly windowSeconds: number;
}

export interface RateDecision {
  readonly allowed: boolean;
  /** Seconds until the current window ends. Zero when allowed. */
  readonly retryAfterSeconds: number;
}

/** A strict fixed-window counter (AGENTS.md §11.7). Each call counts as one hit. */
export interface RateLimiter {
  hit(key: string, rule: RateRule, now: number): Promise<RateDecision>;
}

/** Randomness, injected so use cases stay testable (AGENTS.md §10.1). */
export interface Randomness {
  uuid(): string;
  bytes(count: number): Uint8Array;
}

/** A keyed one-way hash, used so raw IP addresses never reach storage or logs (§11.8). */
export interface KeyedHash {
  hash(value: string): Promise<string>;
}
