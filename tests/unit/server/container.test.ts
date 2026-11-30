import { afterEach, describe, expect, it, vi } from 'vitest';
import { createContainer, referencePrefix } from '../../../src/server/container';
import { validDraft } from '../../support/enquiry-fixtures';

describe('referencePrefix', () => {
  it.each([
    ['Hansika Travels', 'HT'],
    ['  island   atlas  ', 'IA'],
    ['Lanka Road Trips Company', 'LRT'],
    ['Ōkubo & Sons', 'S'],
    ['123', 'REF'],
    ['', 'REF'],
  ])('%s → %s', (name, prefix) => {
    expect(referencePrefix(name)).toBe(prefix);
  });
});

describe('createContainer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const scope = { requestId: 'req-1', waitUntil: () => undefined };
  const env = { demoMode: true, logLevel: 'info' as const };
  const command = {
    draft: validDraft(),
    humanToken: 't',
    remoteIp: null,
    idempotencyKey: 'k',
  };

  it('turns enquiries off, and says which keys are missing, when secrets are not set', async () => {
    const lines: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
      lines.push(String(line));
    });
    const container = createContainer(env, scope, { db: undefined, raw: {} });
    const result = await container.submitEnquiry(command);
    expect(!result.ok && result.error.code).toBe('enquiry.disabled');
    expect(lines.join()).toContain('config.invalid');
    expect(lines.join()).toContain('TURNSTILE_SECRET_KEY');
  });

  it('turns enquiries off when the database binding is missing', async () => {
    const lines: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
      lines.push(String(line));
    });
    const raw = {
      TURNSTILE_SECRET_KEY: 'x',
      TURNSTILE_HOSTNAMES: 'hansika.example',
      IP_HASH_SECRET: 'f'.repeat(64),
    };
    const result = await createContainer(env, scope, { db: undefined, raw }).submitEnquiry(command);
    expect(!result.ok && result.error.code).toBe('enquiry.disabled');
    expect(lines.join()).toContain('"keys":"DB"');
    expect(lines.join()).not.toContain('f'.repeat(64));
  });
});
