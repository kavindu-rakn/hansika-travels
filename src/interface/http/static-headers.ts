import { extractMetaCspPolicies, mergeCspPolicies, parseCsp, serializeCsp } from './csp';
import { HEADER_ONLY_CSP_DIRECTIVES } from './csp-policy';
import { BASE_SECURITY_HEADERS } from './security-headers';

/** Cloudflare's documented limit for one line of a `_headers` file. */
export const HEADERS_FILE_MAX_LINE_LENGTH = 2000;

/**
 * Builds the Cloudflare `_headers` file for prerendered pages (ADR-0006).
 *
 * Static files never pass through the Worker, so this file is their only source of headers.
 * The CSP is the union of every page's Astro-generated meta policy plus the header-only directives.
 * It deliberately sets no Cache-Control, so the adapter can add its immutable rule for /_astro/*.
 *
 * Fails the build instead of shipping a page without a CSP.
 */
export function buildStaticHeadersFile(htmlDocuments: readonly string[]): string {
  const pagePolicies = htmlDocuments.flatMap(extractMetaCspPolicies).map(parseCsp);
  if (pagePolicies.length === 0) {
    throw new Error(
      'No CSP <meta> tags found in the prerendered pages. Is `security.csp` still enabled?',
    );
  }
  const policy = mergeCspPolicies([
    ...pagePolicies,
    parseCsp(HEADER_ONLY_CSP_DIRECTIVES.join(';')),
  ]);

  const lines = [
    '# Generated at build time by integrations/static-security-headers.ts. Do not edit.',
    '/*',
    ...[...BASE_SECURITY_HEADERS, ['Content-Security-Policy', serializeCsp(policy)] as const].map(
      ([name, value]) => `  ${name}: ${value}`,
    ),
  ];

  const tooLong = lines.find((line) => line.length > HEADERS_FILE_MAX_LINE_LENGTH);
  if (tooLong !== undefined) {
    throw new Error(
      `A _headers line is longer than ${String(HEADERS_FILE_MAX_LINE_LENGTH)} characters: ${tooLong.slice(0, 80)}…`,
    );
  }
  return `${lines.join('\n')}\n`;
}
