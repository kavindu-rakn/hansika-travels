import {
  createEnquiry,
  type Enquiry,
  type EnquiryDraft,
  type EnquiryValidationError,
} from '../../domain/enquiry/enquiry';
import { referenceFrom, REFERENCE_RANDOM_BYTES } from '../../domain/enquiry/reference';
import { assertNever } from '../../domain/shared/assert-never';
import { domainError, type DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { Clock } from '../ports/clock';
import type { EnquiryRepository } from '../ports/enquiry-repository';
import type { HumanCheck, KeyedHash, Randomness, RateLimiter, RateRule } from '../ports/guards';
import type { Logger } from '../ports/logger';
import { visitorKey } from './visitor-key';

/**
 * Per visitor (a keyed hash of their address, IPv6 per /64): a few in quick succession, and a
 * ceiling per day. A person sends one or two; the daily cap is kept low so a handful of addresses
 * cannot use up the whole site's daily quota (`dailyLimit`).
 */
export const ENQUIRY_RATE_RULES: readonly RateRule[] = [
  { name: 'enquiry-burst', limit: 3, windowSeconds: 600 },
  { name: 'enquiry-daily', limit: 10, windowSeconds: 86_400 },
];
const DAY_MS = 86_400_000;
const REFERENCE_ATTEMPTS = 3;

interface EnquirySettings {
  /** The `enquiries_enabled` kill switch (AGENTS.md §11.11). */
  readonly enabled: boolean;
  /** Quota circuit breaker: stop taking enquiries after this many per UTC day (§11.7). */
  readonly dailyLimit: number;
  readonly referencePrefix: string;
  readonly knownPlaces: ReadonlySet<string>;
}

export interface SubmitEnquiryDeps {
  readonly repository: EnquiryRepository;
  readonly humanCheck: HumanCheck;
  readonly rateLimiter: RateLimiter;
  readonly randomness: Randomness;
  readonly hasher: KeyedHash;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly settings: EnquirySettings;
}

export interface SubmitEnquiryCommand {
  readonly draft: EnquiryDraft;
  readonly humanToken: string;
  readonly remoteIp: string | null;
  readonly idempotencyKey: string;
}

export interface EnquiryReceived {
  readonly reference: string;
  /** True when this was a repeat of a submission already received (double click, retry). */
  readonly repeat: boolean;
  /** False on the public demo, which keeps no enquiries: the page must not promise a reply. */
  readonly kept: boolean;
}

export type SubmitEnquiryError =
  | DomainError<
      | 'enquiry.disabled'
      | 'enquiry.paused'
      | 'enquiry.human_check_failed'
      | 'enquiry.human_check_unavailable'
    >
  | (DomainError<'enquiry.rate_limited'> & { readonly retryAfterSeconds: number })
  | EnquiryValidationError;

type Outcome = Result<EnquiryReceived, SubmitEnquiryError>;

async function checkRateLimits(
  deps: SubmitEnquiryDeps,
  remoteIp: string | null,
  now: number,
): Promise<Outcome | undefined> {
  const key = await deps.hasher.hash(visitorKey(remoteIp));
  for (const rule of ENQUIRY_RATE_RULES) {
    const decision = await deps.rateLimiter.hit(key, rule, now);
    if (!decision.allowed) {
      deps.logger.warn('enquiry.rate_limited', { rule: rule.name });
      return err({
        ...domainError('enquiry.rate_limited', 'Too many enquiries from this visitor.'),
        retryAfterSeconds: decision.retryAfterSeconds,
      });
    }
  }
  return undefined;
}

async function checkHuman(
  deps: SubmitEnquiryDeps,
  command: SubmitEnquiryCommand,
): Promise<Outcome | undefined> {
  const outcome = await deps.humanCheck.verify(command.humanToken, command.remoteIp);
  if (outcome === 'passed') return undefined;
  deps.logger.warn('enquiry.human_check', { outcome });
  return outcome === 'failed'
    ? err(domainError('enquiry.human_check_failed', 'The bot check did not pass.'))
    : err(domainError('enquiry.human_check_unavailable', 'The bot check could not be reached.'));
}

async function overDailyQuota(deps: SubmitEnquiryDeps, now: number): Promise<boolean> {
  const received = await deps.repository.countReceivedSince(Math.floor(now / DAY_MS) * DAY_MS);
  return received >= deps.settings.dailyLimit;
}

function newReference(deps: SubmitEnquiryDeps): string {
  // Each draw of random bytes almost always yields a reference; a few retries cover the rest.
  for (let draw = 0; draw < 10; draw++) {
    const reference = referenceFrom(
      deps.settings.referencePrefix,
      deps.randomness.bytes(REFERENCE_RANDOM_BYTES),
    );
    if (reference !== undefined) return reference;
  }
  throw new Error('The random source kept producing unusable bytes.');
}

async function save(
  deps: SubmitEnquiryDeps,
  enquiry: Enquiry,
  idempotencyKey: string,
): Promise<EnquiryReceived> {
  let candidate = enquiry;
  for (let attempt = 1; attempt <= REFERENCE_ATTEMPTS; attempt++) {
    const outcome = await deps.repository.add(candidate, idempotencyKey);
    switch (outcome.kind) {
      case 'created':
        return { reference: candidate.reference, repeat: false, kept: true };
      case 'duplicate':
        return { reference: outcome.reference, repeat: true, kept: true };
      case 'not_kept':
        return { reference: candidate.reference, repeat: false, kept: false };
      case 'reference_taken':
        candidate = { ...candidate, reference: newReference(deps) };
        break;
      default:
        return assertNever(outcome);
    }
  }
  throw new Error('Could not find a free enquiry reference.');
}

/**
 * Receives a trip enquiry from the public site.
 *
 * Order matters, cheapest and least exposed first:
 * 1. The kill switch.
 * 2. Validation: pure, no I/O. It also runs before the bot check because tokens are single use,
 *    so a typo must not cost the visitor a fresh challenge.
 * 3. The bot check. Nothing below it writes to D1, so every D1 write needs a solved token.
 * 4. Per-visitor rate limits (D1 counters), then the daily quota, then the save.
 */
export async function submitEnquiry(
  deps: SubmitEnquiryDeps,
  command: SubmitEnquiryCommand,
): Promise<Outcome> {
  if (!deps.settings.enabled)
    return err(domainError('enquiry.disabled', 'Enquiries are switched off.'));
  const now = deps.clock.now();
  const created = createEnquiry(command.draft, {
    id: deps.randomness.uuid(),
    reference: newReference(deps),
    now,
    knownPlaces: deps.settings.knownPlaces,
  });
  if (!created.ok) return created;

  const notHuman = await checkHuman(deps, command);
  if (notHuman !== undefined) return notHuman;
  const limited = await checkRateLimits(deps, command.remoteIp, now);
  if (limited !== undefined) return limited;
  if (await overDailyQuota(deps, now)) {
    deps.logger.warn('enquiry.paused', { dailyLimit: deps.settings.dailyLimit });
    return err(domainError('enquiry.paused', 'The daily enquiry limit has been reached.'));
  }

  const received = await save(deps, created.value, command.idempotencyKey);
  // Only the reference is logged: never names, contact details or trip details (§11.8).
  deps.logger.info(received.repeat ? 'enquiry.repeated' : 'enquiry.received', {
    reference: received.reference,
    kept: received.kept,
  });
  return ok(received);
}
