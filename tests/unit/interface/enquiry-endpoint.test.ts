import { describe, expect, it } from 'vitest';
import type {
  EnquiryReceived,
  SubmitEnquiryCommand,
  SubmitEnquiryError,
} from '../../../src/application/enquiries/submit-enquiry';
import { domainError } from '../../../src/domain/shared/domain-error';
import { err, ok, type Result } from '../../../src/domain/shared/result';
import {
  handleEnquiryPost,
  MAX_ENQUIRY_BYTES,
  toResponse,
} from '../../../src/interface/http/enquiry-endpoint';
import { validRequestBody } from '../../support/enquiry-fixtures';
import { spyLogger } from '../../support/fakes';

type Outcome = Result<EnquiryReceived, SubmitEnquiryError>;

function post(body: BodyInit, contentType = 'application/json'): Request {
  return new Request('https://hansika.example/api/enquiries', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
}

function endpoint(outcome: Outcome = ok({ reference: 'HT-ACDEFG', repeat: false, kept: true })) {
  const commands: SubmitEnquiryCommand[] = [];
  const logger = spyLogger();
  const deps = {
    logger,
    remoteIp: '203.0.113.9',
    submit: (command: SubmitEnquiryCommand) => {
      commands.push(command);
      return Promise.resolve(outcome);
    },
  };
  return { deps, commands, logger };
}

describe('handleEnquiryPost', () => {
  it('turns a well-formed request into one use-case command', async () => {
    const { deps, commands } = endpoint();
    const response = await handleEnquiryPost(post(JSON.stringify(validRequestBody())), deps);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ reference: 'HT-ACDEFG', repeat: false, kept: true });
    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatchObject({
      humanToken: 'XXXX.DUMMY.TOKEN.XXXX',
      remoteIp: '203.0.113.9',
      draft: { name: 'Ada Lovelace', places: ['kandy', 'ella'], adults: 2 },
    });
  });

  it.each(['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', ''])(
    'refuses content type "%s" with 415',
    async (type) => {
      const { deps, commands } = endpoint();
      const response = await handleEnquiryPost(
        post(JSON.stringify(validRequestBody()), type),
        deps,
      );
      expect(response.status).toBe(415);
      expect(commands).toHaveLength(0);
    },
  );

  it('accepts a JSON content type with a charset', async () => {
    const { deps } = endpoint();
    const request = post(JSON.stringify(validRequestBody()), 'application/json; charset=utf-8');
    expect((await handleEnquiryPost(request, deps)).status).toBe(201);
  });

  it('refuses a body that grows past the size cap while being read, with 413', async () => {
    const { deps, commands } = endpoint();
    // No Content-Length is declared here, so the cap is enforced while streaming the body.
    const padded = JSON.stringify(validRequestBody({ website: 'x'.repeat(MAX_ENQUIRY_BYTES) }));
    const request = post(padded);
    expect(request.headers.get('Content-Length')).toBeNull();
    expect((await handleEnquiryPost(request, deps)).status).toBe(413);
    expect(commands).toHaveLength(0);
  });

  it('refuses a declared Content-Length over the cap before reading anything', async () => {
    const { deps, commands } = endpoint();
    const request = new Request('https://hansika.example/api/enquiries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(MAX_ENQUIRY_BYTES + 1),
      },
      body: '{}',
    });
    expect((await handleEnquiryPost(request, deps)).status).toBe(413);
    expect(commands).toHaveLength(0);
  });

  it.each<[string, string]>([
    ['broken JSON', '{"idempotencyKey":'],
    ['an empty body', ''],
    ['an array', '[]'],
    ['an unknown top-level key', JSON.stringify({ ...validRequestBody(), admin: true })],
    ['an unknown contact key', JSON.stringify(validRequestBody({ contact: { role: 'owner' } }))],
    ['a missing token', JSON.stringify(validRequestBody({ humanToken: '' }))],
    ['a bad idempotency key', JSON.stringify(validRequestBody({ idempotencyKey: '1' }))],
  ])('refuses %s with 400', async (_label, body) => {
    const { deps, commands } = endpoint();
    const response = await handleEnquiryPost(post(body), deps);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_request' });
    expect(commands).toHaveLength(0);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a filled honeypot', { website: 'https://spam.example' }],
    ['an impossibly fast fill', { fillMs: 900 }],
  ])('quietly refuses %s and logs only the signal', async (_label, overrides) => {
    const { deps, commands, logger } = endpoint();
    const response = await handleEnquiryPost(
      post(JSON.stringify(validRequestBody(overrides))),
      deps,
    );
    expect(response.status).toBe(400);
    expect(commands).toHaveLength(0);
    expect(logger.lines.map((line) => line.event)).toEqual(['enquiry.bot_signal']);
    expect(logger.text()).not.toContain('spam.example');
  });
});

describe('toResponse', () => {
  const cases: [string, Outcome, number, Record<string, string>][] = [
    ['a repeat', ok({ reference: 'HT-ACDEFG', repeat: true, kept: true }), 200, {}],
    ['a demo submission', ok({ reference: 'HT-ACDEFG', repeat: false, kept: false }), 201, {}],
    [
      'a rate limit',
      err({ ...domainError('enquiry.rate_limited', 'x'), retryAfterSeconds: 42 }),
      429,
      { 'Retry-After': '42' },
    ],
    ['a failed bot check', err(domainError('enquiry.human_check_failed', 'x')), 403, {}],
    [
      'an unreachable bot check',
      err(domainError('enquiry.human_check_unavailable', 'x')),
      503,
      { 'Retry-After': '300' },
    ],
    ['the daily pause', err(domainError('enquiry.paused', 'x')), 503, { 'Retry-After': '300' }],
    ['the kill switch', err(domainError('enquiry.disabled', 'x')), 503, { 'Retry-After': '300' }],
  ];

  it.each(cases)('maps %s', (_label, outcome, status, headers) => {
    const response = toResponse(outcome);
    expect(response.status).toBe(status);
    for (const [name, value] of Object.entries(headers)) {
      expect(response.headers.get(name)).toBe(value);
    }
  });

  it('passes field issues through so the form can point at them', async () => {
    const issues = [{ field: 'email', reason: 'invalid' }] as const;
    const response = toResponse(err({ ...domainError('enquiry.invalid', 'x'), issues }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid', issues });
  });

  it('never puts an internal message in the body', async () => {
    const response = toResponse(err(domainError('enquiry.paused', 'secret internal wording')));
    expect(await response.text()).not.toContain('secret internal wording');
  });
});
