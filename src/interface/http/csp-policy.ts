/**
 * Content Security Policy, in one place (AGENTS.md §11.6, ADR-0006).
 *
 * How the pieces fit:
 * - Astro writes a per-page `<meta>` CSP with hashes of its own inline scripts and styles, plus
 *   META_CSP_DIRECTIVES below.
 * - Prerendered pages: integrations/static-security-headers.ts lifts those meta policies into one
 *   HTTP header in `_headers`, adding HEADER_ONLY_CSP_DIRECTIVES.
 * - On-demand pages: the meta tag still carries the fetch directives with hashes, and the
 *   middleware sends ON_DEMAND_HTML_CSP_DIRECTIVES as a header. Browsers enforce both policies.
 * - JSON responses never render, so they get API_CSP_DIRECTIVES, which allows nothing.
 *
 * Add an origin only when something actually loads from it. Never add 'unsafe-inline' or
 * 'unsafe-eval'.
 */

/** Cloudflare Turnstile loads its script and renders its widget in a frame from here. */
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/** Script sources besides Astro's own hashes (astro.config.ts passes these to `scriptDirective`). */
export const SCRIPT_SOURCES = ["'self'", TURNSTILE_ORIGIN] as const;

export const META_CSP_DIRECTIVES = [
  "default-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  `frame-src ${TURNSTILE_ORIGIN}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
] as const;

/** Browsers ignore these in a `<meta>` policy (and log a console error), so they ride in the header. */
export const HEADER_ONLY_CSP_DIRECTIVES = ["frame-ancestors 'none'"] as const;

export const ON_DEMAND_HTML_CSP_DIRECTIVES = [
  ...HEADER_ONLY_CSP_DIRECTIVES,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
] as const;

export const API_CSP_DIRECTIVES = [
  "default-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
] as const;
