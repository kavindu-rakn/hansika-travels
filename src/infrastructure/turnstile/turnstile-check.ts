import * as z from 'zod';
import type { HumanCheck, HumanCheckOutcome } from '../../application/ports/guards';

/** Cloudflare's server-side validation endpoint (checked against the docs on 2026-11-29). */
export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const siteverifyResponse = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).optional(),
  hostname: z.string().optional(),
  action: z.string().optional(),
});

/**
 * Cloudflare's published Turnstile test secrets (always pass, always fail, already spent). They
 * accept the test widget's dummy token, so a Worker using one has no bot protection at all.
 */
const TEST_SECRETS: ReadonlySet<string> = new Set(
  ['1', '2', '3'].map((kind) => `${kind}x${'0'.repeat(31)}AA`),
);

export function isTurnstileTestSecret(secret: string): boolean {
  return TEST_SECRETS.has(secret);
}

/** Error codes that mean "Cloudflare could not decide", not "this visitor failed". */
const UNAVAILABLE_CODES = new Set([
  'internal-error',
  'missing-input-secret',
  'invalid-input-secret',
]);

export interface TurnstileOptions {
  readonly secret: string;
  /** The action the widget was rendered with. */
  readonly expectedAction: string;
  /**
   * Whether a reply without an action fails. Test keys never return one, so this is off only for
   * them; with a real secret a missing action fails the check.
   */
  readonly requireAction: boolean;
  /** Hostnames allowed to have solved the challenge. Empty means do not check (test keys only). */
  readonly expectedHostnames: readonly string[];
  readonly fetcher?: typeof fetch;
  readonly timeoutMs?: number;
}

function judge(
  body: z.infer<typeof siteverifyResponse>,
  options: TurnstileOptions,
): HumanCheckOutcome {
  if (!body.success) {
    const codes = body['error-codes'] ?? [];
    return codes.some((code) => UNAVAILABLE_CODES.has(code)) ? 'unavailable' : 'failed';
  }
  if (body.action === undefined ? options.requireAction : body.action !== options.expectedAction) {
    return 'failed';
  }
  const { hostname } = body;
  if (
    options.expectedHostnames.length > 0 &&
    (hostname === undefined || !options.expectedHostnames.includes(hostname))
  ) {
    return 'failed';
  }
  return 'passed';
}

/** Turnstile server-side validation (AGENTS.md §11.7). Fails closed on anything unexpected. */
export function turnstileCheck(options: TurnstileOptions): HumanCheck {
  const fetcher = options.fetcher ?? fetch;
  return {
    async verify(token: string, remoteIp: string | null): Promise<HumanCheckOutcome> {
      const form = new URLSearchParams({ secret: options.secret, response: token });
      if (remoteIp !== null) form.set('remoteip', remoteIp);
      try {
        const response = await fetcher(SITEVERIFY_URL, {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(options.timeoutMs ?? 5000),
        });
        if (!response.ok) return 'unavailable';
        const body = siteverifyResponse.safeParse(await response.json());
        return body.success ? judge(body.data, options) : 'unavailable';
      } catch {
        return 'unavailable';
      }
    },
  };
}
