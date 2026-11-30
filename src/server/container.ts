import { brand } from '../../brand.config';
import {
  submitEnquiry,
  type EnquiryReceived,
  type SubmitEnquiryCommand,
  type SubmitEnquiryError,
} from '../application/enquiries/submit-enquiry';
import type { Clock } from '../application/ports/clock';
import type { Logger } from '../application/ports/logger';
import { PLACE_IDS } from '../domain/journey/places';
import { domainError } from '../domain/shared/domain-error';
import { err, type Result } from '../domain/shared/result';
import { hmacHash, webRandomness } from '../infrastructure/crypto/web-crypto';
import { d1EnquiryRepository } from '../infrastructure/db/d1-enquiry-repository';
import { d1RateLimiter } from '../infrastructure/db/d1-rate-limiter';
import { createJsonLogger } from '../infrastructure/logging/json-logger';
import { systemClock } from '../infrastructure/time/system-clock';
import { turnstileCheck } from '../infrastructure/turnstile/turnstile-check';
import { parseEnquiryConfig, type AppEnv } from './env';

/** What a single request is allowed to know about its runtime. */
export interface RequestScope {
  /** Correlation ID shown to visitors on error pages and attached to every log line. */
  readonly requestId: string;
  /** Lets non-critical work (audit, cache purge) finish after the response is sent. */
  readonly waitUntil: (work: Promise<unknown>) => void;
}

/** Platform bindings, plus the raw variables each feature parses for itself. */
export interface PlatformBindings {
  readonly db: D1Database | undefined;
  readonly raw: unknown;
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
  readonly submitEnquiry: (
    command: SubmitEnquiryCommand,
  ) => Promise<Result<EnquiryReceived, SubmitEnquiryError>>;
}

/** "Hansika Travels" becomes "HT": the prefix of enquiry references, so a rebrand changes it too. */
export function referencePrefix(name: string): string {
  const initials = name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  return initials.slice(0, 3) || 'REF';
}

function enquiryHandler(platform: PlatformBindings, logger: Logger): Container['submitEnquiry'] {
  return (command) => {
    const config = parseEnquiryConfig(platform.raw);
    if (!config.ok || platform.db === undefined) {
      logger.error('config.invalid', {
        feature: 'enquiries',
        keys: config.ok ? 'DB' : config.error.invalidKeys.join(','),
      });
      return Promise.resolve(err(domainError('enquiry.disabled', 'Enquiries are not configured.')));
    }
    const db = platform.db;
    const settings = config.value;
    return submitEnquiry(
      {
        repository: d1EnquiryRepository(db),
        humanCheck: turnstileCheck({
          secret: settings.turnstileSecret,
          expectedAction: 'enquiry',
          requireAction: !settings.turnstileTestKeys,
          expectedHostnames: settings.turnstileHostnames,
        }),
        rateLimiter: d1RateLimiter(db),
        randomness: webRandomness,
        hasher: hmacHash(settings.ipHashSecret),
        clock: systemClock,
        logger,
        settings: {
          enabled: settings.enabled,
          dailyLimit: settings.dailyLimit,
          referencePrefix: referencePrefix(brand.name),
          knownPlaces: PLACE_IDS,
        },
      },
      command,
    );
  };
}

/** The composition root: the one place adapters are chosen and wired to ports. */
export function createContainer(
  env: AppEnv,
  scope: RequestScope,
  platform: PlatformBindings,
): Container {
  const logger = createJsonLogger({ level: env.logLevel, base: { requestId: scope.requestId } });
  return {
    env,
    clock: systemClock,
    logger,
    waitUntil: scope.waitUntil,
    submitEnquiry: enquiryHandler(platform, logger),
  };
}
