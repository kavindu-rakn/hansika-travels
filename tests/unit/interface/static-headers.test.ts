import { describe, expect, it } from 'vitest';
import {
  buildStaticHeadersFile,
  HEADERS_FILE_MAX_LINE_LENGTH,
} from '../../../src/interface/http/static-headers';

const page = (scriptHash: string): string =>
  `<html><head><meta http-equiv="content-security-policy" content="default-src 'self'; script-src 'self' '${scriptHash}'; style-src 'self'"></head></html>`;

describe('buildStaticHeadersFile', () => {
  it('writes one catch-all rule with the merged CSP and every base security header', () => {
    const file = buildStaticHeadersFile([page('sha256-one'), page('sha256-two')]);
    const lines = file.trimEnd().split('\n');

    expect(lines[1]).toBe('/*');
    expect(file).toContain(
      "  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-one' 'sha256-two'; style-src 'self'; frame-ancestors 'none'",
    );
    expect(file).toContain('  Strict-Transport-Security: max-age=63072000; includeSubDomains');
    expect(file).toContain('  X-Content-Type-Options: nosniff');
    expect(file).toContain('  X-Frame-Options: DENY');
  });

  it('sets no Cache-Control, so it never collides with the adapter rule for /_astro/*', () => {
    expect(buildStaticHeadersFile([page('sha256-one')])).not.toMatch(/cache-control/i);
  });

  it('fails the build when no page carries a CSP, instead of shipping without one', () => {
    expect(() => buildStaticHeadersFile(['<html><head></head></html>'])).toThrow(
      /No CSP <meta> tags/,
    );
  });

  it('fails the build when a line would exceed the _headers limit', () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      page(`sha256-${'x'.repeat(40)}${String(index)}`),
    );
    expect(() => buildStaticHeadersFile(many)).toThrow(
      new RegExp(String(HEADERS_FILE_MAX_LINE_LENGTH)),
    );
  });
});
