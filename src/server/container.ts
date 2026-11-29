import type { Clock } from '../application/ports/clock';
import type { Logger } from '../application/ports/logger';
import { createJsonLogger } from '../infrastructure/logging/json-logger';
import { systemClock } from '../infrastructure/time/system-clock';
import type { AppEnv } from './env';

/** What a single request is allowed to know about its runtime. */
export interface RequestScope {
  /** Correlation ID shown to visitors on error pages and attached to every log line. */
  readonly requestId: string;
  /** Lets non-critical work (audit, cache purge) finish after the response is sent. */
  readonly waitUntil: (work: Promise<unknown>) => void;
}

/**
 * Everything a request handler may use. Built fresh per request because Workers bindings are
 * per request; nothing here is a global singleton (AGENTS.md §10.1).
 */
export interface Container {
  readonly env: AppEnv;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly waitUntil: RequestScope['waitUntil'];
}

/** The composition root: the one place adapters are chosen and wired to ports. */
export function createContainer(env: AppEnv, scope: RequestScope): Container {
  return {
    env,
    clock: systemClock,
    logger: createJsonLogger({ level: env.logLevel, base: { requestId: scope.requestId } }),
    waitUntil: scope.waitUntil,
  };
}
