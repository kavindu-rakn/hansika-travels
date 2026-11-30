import { describe, expect, it } from 'vitest';
import type { RateLimiter } from '../../../src/application/ports/guards';
import type { HumanCheckOutcome } from '../../../src/application/ports/guards';
import {
  ENQUIRY_RATE_RULES,
  submitEnquiry,
  type SubmitEnquiryCommand,
  type SubmitEnquiryDeps,
} from '../../../src/application/enquiries/submit-enquiry';
import { demoEnquiryRepository } from '../../../src/infrastructure/demo/demo-enquiry-repository';
import {
  memoryEnquiryRepository,
  memoryRateLimiter,
  type MemoryEnquiryRepository,
} from '../../../src/infrastructure/memory/memory-adapters';
import { KNOWN_PLACES, NOW, validDraft } from '../../support/enquiry-fixtures';
import {
  fakeHasher,
  fakeHumanCheck,
  fixedClock,
  scriptedRandomness,
  spyLogger,
  type FakeHumanCheck,
  type SpyLogger,
} from '../../support/fakes';

// Bytes 0..5 map to "ACDEFG"; 6..11 map to "HJKMNP".
const FIRST = [0, 1, 2, 3, 4, 5];
const SECOND = [6, 7, 8, 9, 10, 11];

interface Harness {
  readonly deps: SubmitEnquiryDeps;
  readonly repository: MemoryEnquiryRepository;
  readonly humanCheck: FakeHumanCheck;
  readonly logger: SpyLogger;
}

function harness(
  options: {
    enabled?: boolean;
    dailyLimit?: number;
    human?: HumanCheckOutcome;
    draws?: (readonly number[])[];
    rateLimiter?: RateLimiter;
    repository?: MemoryEnquiryRepository;
  } = {},
): Harness {
  const repository = options.repository ?? memoryEnquiryRepository();
  const humanCheck = fakeHumanCheck(options.human ?? 'passed');
  const logger = spyLogger();
  return {
    repository,
    humanCheck,
    logger,
    deps: {
      repository,
      humanCheck,
      rateLimiter: options.rateLimiter ?? memoryRateLimiter(),
      randomness: scriptedRandomness(options.draws ?? [FIRST]),
      hasher: fakeHasher,
      clock: fixedClock(NOW),
      logger,
      settings: {
        enabled: options.enabled ?? true,
        dailyLimit: options.dailyLimit ?? 200,
        referencePrefix: 'HT',
        knownPlaces: KNOWN_PLACES,
      },
    },
  };
}

function command(overrides: Partial<SubmitEnquiryCommand> = {}): SubmitEnquiryCommand {
  return {
    draft: validDraft(),
    humanToken: 'token-1',
    remoteIp: '203.0.113.9',
    idempotencyKey: 'key-1',
    ...overrides,
  };
}

describe('submitEnquiry', () => {
  it('saves a valid enquiry and hands back its reference', async () => {
    const { deps, repository, humanCheck } = harness();
    const result = await submitEnquiry(deps, command());
    expect(result).toEqual({
      ok: true,
      value: { reference: 'HT-ACDEFG', repeat: false, kept: true },
    });
    expect(repository.saved).toHaveLength(1);
    expect(repository.saved[0]?.contact.email).toBe('ada@example.com');
    expect(humanCheck.calls).toEqual([{ token: 'token-1', remoteIp: '203.0.113.9' }]);
  });

  it('logs the reference and nothing personal', async () => {
    const { deps, logger } = harness();
    await submitEnquiry(deps, command());
    expect(logger.lines.map((line) => line.event)).toEqual(['enquiry.received']);
    const logged = logger.text();
    for (const secret of [
      'Ada',
      'ada@example.com',
      '7700',
      '203.0.113.9',
      'kandy',
      'slow mornings',
    ]) {
      expect(logged).not.toContain(secret);
    }
  });

  it('on the public demo, checks everything as usual, keeps nothing and says so', async () => {
    const { deps, humanCheck, logger } = harness();
    const demo = { ...deps, repository: demoEnquiryRepository() };
    const result = await submitEnquiry(demo, command());
    expect(result).toEqual({
      ok: true,
      value: { reference: 'HT-ACDEFG', repeat: false, kept: false },
    });
    expect(humanCheck.calls).toHaveLength(1);
    expect(logger.lines).toEqual([
      expect.objectContaining({
        event: 'enquiry.received',
        fields: { reference: 'HT-ACDEFG', kept: false },
      }),
    ]);
    // Invalid input is still refused: the demo is the real form with nowhere to put the result.
    const invalid = await submitEnquiry(demo, command({ draft: { ...validDraft(), name: '' } }));
    expect(invalid.ok).toBe(false);
  });

  it('returns the first reference for a repeat submission instead of saving twice', async () => {
    const { deps, repository } = harness({ draws: [FIRST, SECOND] });
    await submitEnquiry(deps, command());
    const again = await submitEnquiry(deps, command({ humanToken: 'token-2' }));
    expect(again).toEqual({
      ok: true,
      value: { reference: 'HT-ACDEFG', repeat: true, kept: true },
    });
    expect(repository.saved).toHaveLength(1);
  });

  it('draws a new reference when the first one is already taken', async () => {
    const repository = memoryEnquiryRepository();
    // Someone else already holds HT-ACDEFG.
    await submitEnquiry(harness({ repository }).deps, command({ idempotencyKey: 'other' }));
    const { deps } = harness({ repository, draws: [FIRST, SECOND] });
    const result = await submitEnquiry(deps, command());
    expect(result).toEqual({
      ok: true,
      value: { reference: 'HT-HJKMNP', repeat: false, kept: true },
    });
    expect(repository.saved.map((enquiry) => enquiry.reference)).toEqual([
      'HT-ACDEFG',
      'HT-HJKMNP',
    ]);
  });

  it('gives up loudly if every reference it draws is taken', async () => {
    const repository = memoryEnquiryRepository();
    await submitEnquiry(harness({ repository }).deps, command({ idempotencyKey: 'other' }));
    const { deps } = harness({ repository, draws: [FIRST] });
    await expect(submitEnquiry(deps, command())).rejects.toThrow(/free enquiry reference/);
  });

  it('refuses straight away when enquiries are switched off', async () => {
    const { deps, humanCheck, repository } = harness({ enabled: false });
    const result = await submitEnquiry(deps, command());
    expect(!result.ok && result.error.code).toBe('enquiry.disabled');
    expect(humanCheck.calls).toHaveLength(0);
    expect(repository.saved).toHaveLength(0);
  });

  it('checks the enquiry before spending the single-use bot-check token', async () => {
    const { deps, humanCheck } = harness();
    const result = await submitEnquiry(deps, command({ draft: validDraft({ email: 'nope' }) }));
    expect(!result.ok && result.error.code).toBe('enquiry.invalid');
    expect(humanCheck.calls).toHaveLength(0);
  });

  it.each<[HumanCheckOutcome, string]>([
    ['failed', 'enquiry.human_check_failed'],
    ['unavailable', 'enquiry.human_check_unavailable'],
  ])('stops when the bot check is %s', async (outcome, code) => {
    const { deps, repository } = harness({ human: outcome });
    const result = await submitEnquiry(deps, command());
    expect(!result.ok && result.error.code).toBe(code);
    expect(repository.saved).toHaveLength(0);
  });

  it('rate limits a burst from one visitor and says when to try again', async () => {
    // A fresh reference for each saved enquiry.
    const draws = Array.from({ length: 8 }, (_, draw) =>
      Array.from({ length: 6 }, (_, i) => (draw * 6 + i) % 25),
    );
    const { deps, repository } = harness({ draws });
    const burst = ENQUIRY_RATE_RULES[0]?.limit ?? 0;
    for (let i = 0; i < burst; i++) {
      const sent = await submitEnquiry(deps, command({ idempotencyKey: `k${String(i)}` }));
      expect(sent.ok).toBe(true);
    }
    expect(repository.saved).toHaveLength(burst);
    const result = await submitEnquiry(deps, command());
    expect(result.ok).toBe(false);
    if (result.ok || result.error.code !== 'enquiry.rate_limited')
      throw new Error('expected a rate limit');
    expect(result.error.retryAfterSeconds).toBeGreaterThan(0);
    expect(result.error.retryAfterSeconds).toBeLessThanOrEqual(600);
  });

  it('spends no D1 writes on enquiries that fail validation or the bot check', async () => {
    let hits = 0;
    const rateLimiter: RateLimiter = {
      hit: () => {
        hits++;
        return Promise.resolve({ allowed: true, retryAfterSeconds: 0 });
      },
    };
    const invalid = harness({ rateLimiter });
    await submitEnquiry(invalid.deps, command({ draft: validDraft({ email: 'nope' }) }));
    const bot = harness({ rateLimiter, human: 'failed' });
    await submitEnquiry(bot.deps, command());
    expect(hits).toBe(0);
    expect([...invalid.repository.saved, ...bot.repository.saved]).toHaveLength(0);
  });

  it('counts visitors by hashed address, never the raw one', async () => {
    const keys: string[] = [];
    const rateLimiter: RateLimiter = {
      hit: (key) => {
        keys.push(key);
        return Promise.resolve({ allowed: true, retryAfterSeconds: 0 });
      },
    };
    const { deps } = harness({ rateLimiter });
    await submitEnquiry(deps, command());
    expect(keys.length).toBe(ENQUIRY_RATE_RULES.length);
    expect(keys.join()).not.toContain('203.0.113.9');
  });

  it('pauses gracefully once the daily quota is reached', async () => {
    const repository = memoryEnquiryRepository();
    await submitEnquiry(harness({ repository }).deps, command({ idempotencyKey: 'earlier' }));
    const { deps, logger } = harness({ repository, dailyLimit: 1, draws: [SECOND] });
    const result = await submitEnquiry(deps, command());
    expect(!result.ok && result.error.code).toBe('enquiry.paused');
    expect(repository.saved).toHaveLength(1);
    expect(logger.lines.map((line) => line.event)).toContain('enquiry.paused');
  });
});
