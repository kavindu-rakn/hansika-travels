# Threat model

**Status:** draft v0.1 (Phase 0, 2026-11-28). Update whenever the attack surface changes
(`AGENTS.md` §11.1). Method: STRIDE per data flow. Status values: **done** (implemented and tested),
**planned (Phase N)**, **accepted** (residual risk, with reason).

## 1. Scope

A public marketing site with a trip-enquiry form, a request-to-book flow and an admin dashboard for a
non-technical owner. Hosted on Cloudflare Workers with D1 (data) and R2 (media). No payments.

What exists today: two prerendered pages, a health endpoint, the security-header pipeline and the
CI gates. Everything else in this model is designed ahead of time.

## 2. Assets

| Asset                                              | Why it matters                                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Owner and staff accounts                           | Full control of enquiries, bookings, tours and the contact details shown to guests             |
| Enquiry and booking personal data                  | Names and contact details; travel dates and party makeup reveal when people are away from home |
| Contact details and WhatsApp number on the site    | Changing them redirects guests (and their money) to a fraudster                                |
| Uploaded media                                     | Could carry scripts or location metadata                                                       |
| Secrets (Turnstile, auth, Cloudflare API token)    | Lead to account or infrastructure takeover                                                     |
| Domain, DNS and brand reputation                   | Spoofing and phishing aimed at the agency's guests                                             |
| Free-tier quotas (D1 reads and writes, Worker CPU) | Exhausting them takes the site's dynamic features down for the day                             |

## 3. Actors

Anonymous visitors · bots and scrapers · malicious visitors · a compromised staff account · a
compromised dependency or GitHub Action · a phisher impersonating the agency.

## 4. Data flows and trust boundaries

```
DF1  Visitor ──HTTPS──▶ Cloudflare asset layer (prerendered pages)          [no Worker code]
DF2  Visitor ──HTTPS──▶ Worker: middleware ▶ enquiry/booking endpoint ▶ use case ▶ D1
DF3  Owner ──HTTPS──▶ Worker: auth ▶ admin endpoint ▶ use case ▶ D1 / R2
DF4  Developer ──git──▶ GitHub ▶ Actions (CI gates) ▶ wrangler deploy ▶ Cloudflare
DF5  Registrar / DNS ──▶ Cloudflare zone ──▶ Worker route                    [Phase 6]
```

Trust boundaries: the internet to Cloudflare; the Worker to D1 and R2; GitHub Actions to Cloudflare
(API token); third-party packages to our build.

## 5. STRIDE by flow

### DF1 · Public static pages

| Threat                     | Example                                         | Control                                                                                                                         | Status |
| -------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Tampering (XSS)            | Injected script in a page                       | CSP with hashes only, no `unsafe-inline` or `unsafe-eval`, delivered as a header via `_headers`; source scan bans raw-HTML APIs | done   |
| Tampering (clickjacking)   | Site framed by an attacker                      | `frame-ancestors 'none'` + `X-Frame-Options: DENY`                                                                              | done   |
| Information disclosure     | Referrer leaks, MIME sniffing                   | `Referrer-Policy`, `nosniff`, `COOP`, `CORP`                                                                                    | done   |
| Spoofing                   | Downgrade to HTTP                               | HSTS (two years, no preload yet, ADR-0014)                                                                                      | done   |
| Elevation via browser APIs | Embedded content asks for camera or geolocation | `Permissions-Policy` denies them                                                                                                | done   |

### DF2 · Enquiry and booking submissions (Phase 1 and 3)

| Threat                         | Example                              | Control                                                                                                    | Status                                                  |
| ------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Spoofing / repudiation         | Bot floods enquiries                 | Turnstile (server-side verify: action, hostname, single use), honeypot, minimum fill time                  | planned (1)                                             |
| Denial of service              | Exhausting D1 write quota            | Rate-limit binding (loose) plus strict D1 counters; quota circuit breaker with WhatsApp or mailto fallback | planned (1)                                             |
| Tampering                      | Oversized or malformed payloads      | Zod `.strict()` schemas, length caps, NFC, request size cap, content-type check                            | planned (1); value objects done                         |
| Tampering (stored XSS)         | `<script>` in a name, shown in admin | Plain-text rendering, no auto-linking, XSS corpus tests                                                    | planned (1–2)                                           |
| CSRF                           | Cross-site form post                 | Astro `checkOrigin` (on) + our Origin and Sec-Fetch-Site check per manifest                                | partly done (Astro check on; manifest invariant tested) |
| Tampering (races)              | Double submit, double booking        | Idempotency keys; guarded transitions with optimistic concurrency                                          | planned (1, 3); state machine done                      |
| Information disclosure         | Confirmation page by guessable ID    | 128-bit CSPRNG tokens, stored hashed, expiring; short reference codes grant nothing                        | planned (3)                                             |
| Information disclosure         | Errors leak internals                | One error mapper: generic copy plus a correlation ID                                                       | done                                                    |
| Information disclosure (cache) | Personal response cached at the edge | Manifest cache policy; `no-store` forced on anything not public; unknown routes fail closed                | done                                                    |

### DF3 · Admin (Phase 2)

| Threat                 | Example                                          | Control                                                                                            | Status                             |
| ---------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Spoofing               | Credential stuffing, phishing                    | Passkey-first (WebAuthn); password + TOTP fallback; HIBP check; MFA mandatory before launch        | planned (2)                        |
| Spoofing               | User enumeration                                 | Generic errors, constant timing, no enumeration on any endpoint                                    | planned (2)                        |
| Spoofing               | Account takeover through recovery                | No email reset; backup codes or developer-run script with out-of-band verification                 | planned (2)                        |
| Elevation              | Staff changes contact details or WhatsApp number | `can(actor, action, resource)` in use cases; owner-only settings; step-up re-auth; dashboard alert | planned (2)                        |
| Elevation              | IDOR on enquiries, bookings, media               | Authorise every object access; IDOR tests                                                          | planned (2)                        |
| Tampering              | Malicious upload (polyglot, SVG, EXIF location)  | Admin only; magic-byte check; no SVG; client-side and server-side re-encode; random keys           | planned (2)                        |
| Repudiation            | "I didn't change that"                           | Append-only `audit_log`; security activity page                                                    | planned (2)                        |
| Information disclosure | Admin page cached                                | Session routes forced `no-store`, `noindex` (manifest invariant)                                   | done (invariant); planned (routes) |

### DF4 · CI/CD and supply chain

| Threat                 | Example                             | Control                                                                                                                                                                                           | Status                           |
| ---------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Tampering              | Malicious new package version       | pnpm `minimumReleaseAge` 3 days; `strictDepBuilds` with reviewed `allowBuilds`; `blockExoticSubdeps`; `trustPolicy: no-downgrade`; frozen lockfile in CI                                          | done                             |
| Tampering              | Compromised GitHub Action           | Actions pinned to commit SHAs; read-only default permissions; no `pull_request_target`                                                                                                            | done                             |
| Information disclosure | Secret committed to the public repo | gitleaks pre-commit hook and CI scan; `.gitignore` for `.env` and `.dev.vars`                                                                                                                     | done (hook needs local gitleaks) |
| Tampering              | Vulnerable dependency               | OSV-Scanner, `pnpm audit`, dependency review, CodeQL, Dependabot (3-day cooldown)                                                                                                                 | done (runs once on GitHub)       |
| Elevation              | Over-scoped Cloudflare API token    | Token scoped to Workers, D1, R2 on one account; GitHub secret; rotation runbook                                                                                                                   | planned (deploy)                 |
| Tampering              | Layer rules eroded over time        | dependency-cruiser, ESLint import bans, source scan, knip                                                                                                                                         | done                             |
| Tampering              | Roadmap issue misused or spoofed    | Only the Roadmap job has `issues: write`; it runs the script from the default branch, skips fork and Dependabot PRs, ignores fork PRs, lists no unmilestoned titles and escapes titles (ADR-0023) | done                             |

### DF5 · Domain and DNS (Phase 6)

Registrar lock, DNSSEC, CAA, SPF/DKIM/DMARC `p=reject` (null SPF if no mail is sent), no dangling
records, owner-owned accounts with MFA. Fraud notice page for guests. **planned (6)**.

## 6. Abuse cases (`AGENTS.md` §11.2) to test

Each becomes at least one automated test when its feature lands: bot flooding · user enumeration ·
credential stuffing · stored XSS (enquiry fields, journal Markdown) · IDOR · CSRF · clickjacking ·
open redirects · upload abuse · cache poisoning and deception · SSRF (none intended; `/_image` allows no
remote domains) · quota exhaustion · supply-chain compromise · secrets in the repo · recovery takeover ·
dangling DNS · domain spoofing and booking-fraud phishing · leaks through logs and errors · CSV
injection (if export is added) · race conditions.

## 7. Residual risks and open questions

- **CSP reporting** is not wired (ADR-0006). Violations are invisible until a report endpoint exists.
- **Workers Rate Limiting binding** is approximate by design; strict limits need D1 or a Durable Object.
- **Legal requirements** (GDPR, UK GDPR, Sri Lanka PDPA) need a qualified professional. The site must
  never claim compliance.
- **Free-tier limits** can still be hit by a determined attacker; the circuit breaker makes it fail
  gracefully, not impossible.

## Change log

- 2026-11-28 · v0.1 · First draft (Phase 0).
