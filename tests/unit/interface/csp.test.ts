import { describe, expect, it } from 'vitest';
import {
  directivesToHeader,
  extractMetaCspPolicies,
  mergeCspPolicies,
  parseCsp,
  serializeCsp,
} from '../../../src/interface/http/csp';
import { META_CSP_DIRECTIVES } from '../../../src/interface/http/csp-policy';

describe('parseCsp / serializeCsp', () => {
  it('round-trips a policy, normalising whitespace and case', () => {
    const policy = parseCsp(
      "DEFAULT-SRC 'self';img-src  'self' data: ;; upgrade-insecure-requests",
    );
    expect(serializeCsp(policy)).toBe(
      "default-src 'self'; img-src 'self' data:; upgrade-insecure-requests",
    );
  });

  it('keeps the first of a repeated directive, as browsers do', () => {
    expect(serializeCsp(parseCsp("script-src 'self'; script-src *"))).toBe("script-src 'self'");
  });
});

describe('mergeCspPolicies', () => {
  it('unions sources per directive without duplicates', () => {
    const merged = mergeCspPolicies([
      parseCsp("script-src 'self' 'sha256-a'; style-src 'self'"),
      parseCsp("script-src 'self' 'sha256-b'; frame-ancestors 'none'"),
    ]);
    expect(serializeCsp(merged)).toBe(
      "script-src 'self' 'sha256-a' 'sha256-b'; style-src 'self'; frame-ancestors 'none'",
    );
  });

  it("drops 'none' when another source joins it, because the combination is invalid", () => {
    const merged = mergeCspPolicies([parseCsp("img-src 'none'"), parseCsp("img-src 'self'")]);
    expect(serializeCsp(merged)).toBe("img-src 'self'");
  });

  it("keeps a lone 'none'", () => {
    expect(
      serializeCsp(
        mergeCspPolicies([parseCsp("object-src 'none'"), parseCsp("object-src 'none'")]),
      ),
    ).toBe("object-src 'none'");
  });
});

describe('extractMetaCspPolicies', () => {
  it('finds the CSP meta tag and decodes HTML entities in its content', () => {
    const html =
      '<head><meta charset="utf-8"><meta http-equiv="content-security-policy" content="script-src &#39;self&#39; &#39;sha256-x=&#39;"></head>';
    expect(extractMetaCspPolicies(html)).toEqual(["script-src 'self' 'sha256-x='"]);
  });

  it('accepts single-quoted attributes and any attribute order', () => {
    const html = `<meta content='default-src "self"' http-equiv='Content-Security-Policy'>`;
    expect(extractMetaCspPolicies(html)).toEqual(['default-src "self"']);
  });

  it('ignores other meta tags', () => {
    expect(extractMetaCspPolicies('<meta name="description" content="script-src *">')).toEqual([]);
  });
});

describe('META_CSP_DIRECTIVES', () => {
  it("never allows 'unsafe-inline' or 'unsafe-eval' (AGENTS.md §11.6)", () => {
    expect(directivesToHeader(META_CSP_DIRECTIVES)).not.toMatch(/unsafe-(inline|eval)/);
  });

  it('carries no directive that browsers ignore in a meta tag', () => {
    const names = [...parseCsp(META_CSP_DIRECTIVES.join(';')).keys()];
    expect(names).not.toContain('frame-ancestors');
    expect(names).not.toContain('report-uri');
    expect(names).not.toContain('sandbox');
  });
});
