import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isTurnstileTestSecret,
  SITEVERIFY_URL,
  turnstileCheck,
  type TurnstileOptions,
} from '../../../src/infrastructure/turnstile/turnstile-check';

interface Sent {
  readonly url: string;
  readonly form: URLSearchParams;
}

function fakeFetch(reply: () => Response | Promise<Response>): {
  fetcher: typeof fetch;
  sent: Sent[];
} {
  const sent: Sent[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const body = init?.body;
    sent.push({
      url: typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      form: body instanceof URLSearchParams ? body : new URLSearchParams(),
    });
    return reply();
  };
  return { fetcher, sent };
}

function check(reply: () => Response | Promise<Response>, options: Partial<TurnstileOptions> = {}) {
  const { fetcher, sent } = fakeFetch(reply);
  const humanCheck = turnstileCheck({
    secret: 'test-secret',
    expectedAction: 'enquiry',
    requireAction: false,
    expectedHostnames: [],
    fetcher,
    ...options,
  });
  return { humanCheck, sent };
}

const reply =
  (body: unknown, status = 200) =>
  () =>
    Response.json(body, { status });

describe('turnstileCheck', () => {
  it('posts the secret, token and visitor address as a form to siteverify', async () => {
    const { humanCheck, sent } = check(reply({ success: true }));
    expect(await humanCheck.verify('tok', '203.0.113.9')).toBe('passed');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(SITEVERIFY_URL);
    expect(Object.fromEntries(sent[0]?.form ?? [])).toEqual({
      secret: 'test-secret',
      response: 'tok',
      remoteip: '203.0.113.9',
    });
  });

  it('leaves out the address when there is none', async () => {
    const { humanCheck, sent } = check(reply({ success: true }));
    await humanCheck.verify('tok', null);
    expect(sent[0]?.form.has('remoteip')).toBe(false);
  });

  it.each<[string, unknown, Partial<TurnstileOptions>, string]>([
    [
      'a solved challenge',
      { success: true, action: 'enquiry', hostname: 'a.example' },
      {},
      'passed',
    ],
    ['a test-key reply with no action', { success: true, hostname: 'example.com' }, {}, 'passed'],
    [
      'a reply with no action when real keys require one',
      { success: true, hostname: 'hansika.example' },
      { requireAction: true },
      'failed',
    ],
    [
      'the right action with real keys',
      { success: true, action: 'enquiry', hostname: 'hansika.example' },
      { requireAction: true, expectedHostnames: ['hansika.example'] },
      'passed',
    ],
    ['a token from another form', { success: true, action: 'login' }, {}, 'failed'],
    [
      'a token solved on another site',
      { success: true, hostname: 'evil.example' },
      { expectedHostnames: ['hansika.example'] },
      'failed',
    ],
    [
      'a token with no hostname when one is required',
      { success: true },
      { expectedHostnames: ['hansika.example'] },
      'failed',
    ],
    [
      'the right hostname',
      { success: true, hostname: 'hansika.example' },
      { expectedHostnames: ['www.hansika.example', 'hansika.example'] },
      'passed',
    ],
    [
      'an expired or reused token',
      { success: false, 'error-codes': ['timeout-or-duplicate'] },
      {},
      'failed',
    ],
    ['a forged token', { success: false, 'error-codes': ['invalid-input-response'] }, {}, 'failed'],
    [
      'a Cloudflare-side error',
      { success: false, 'error-codes': ['internal-error'] },
      {},
      'unavailable',
    ],
    [
      'our own bad secret',
      { success: false, 'error-codes': ['invalid-input-secret'] },
      {},
      'unavailable',
    ],
    ['a reply in an unknown shape', { ok: 'yes' }, {}, 'unavailable'],
  ])('judges %s as %s', async (_label, body, options, expected) => {
    const { humanCheck } = check(reply(body), options);
    expect(await humanCheck.verify('tok', null)).toBe(expected);
  });

  it('fails closed when siteverify answers with an HTTP error', async () => {
    const { humanCheck } = check(reply({ success: true }, 500));
    expect(await humanCheck.verify('tok', null)).toBe('unavailable');
  });

  it('fails closed on a network error or a body that is not JSON', async () => {
    const offline = check(() => Promise.reject(new TypeError('network down')));
    expect(await offline.humanCheck.verify('tok', null)).toBe('unavailable');
    const garbled = check(() => new Response('<html>', { status: 200 }));
    expect(await garbled.humanCheck.verify('tok', null)).toBe('unavailable');
  });

  it('gives up when siteverify is too slow', async () => {
    const { fetcher } = fakeFetch(() => Response.json({ success: true }));
    const slow: typeof fetch = (input, init) =>
      new Promise((resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('timed out', 'TimeoutError'));
        });
        setTimeout(() => {
          resolve(fetcher(input, init));
        }, 1000);
      });
    const humanCheck = turnstileCheck({
      secret: 's',
      expectedAction: 'enquiry',
      requireAction: true,
      expectedHostnames: [],
      fetcher: slow,
      timeoutMs: 20,
    });
    expect(await humanCheck.verify('tok', null)).toBe('unavailable');
  });
});

describe('isTurnstileTestSecret', () => {
  it("recognises Cloudflare's published test secrets, including the one in .dev.vars.example", () => {
    const example = readFileSync('.dev.vars.example', 'utf8');
    const secret = /^TURNSTILE_SECRET_KEY=(.+)$/m.exec(example)?.[1]?.trim() ?? '';
    expect(isTurnstileTestSecret(secret)).toBe(true);
    expect(isTurnstileTestSecret(secret.replace(/^1x/, '2x'))).toBe(true);
    expect(isTurnstileTestSecret(secret.replace(/^1x/, '3x'))).toBe(true);
  });

  it('treats anything else as a real secret', () => {
    expect(isTurnstileTestSecret('0x4AAAAAAAexampleRealLookingSecret')).toBe(false);
    expect(isTurnstileTestSecret('')).toBe(false);
  });
});
