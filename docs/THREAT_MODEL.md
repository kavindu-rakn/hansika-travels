# Threat model

**Status:** draft v0.5 (Phase 1, slice 1b, 2026-11-30). Update whenever the attack surface changes
(`AGENTS.md` §11.1). Method: STRIDE per data flow. Status values: **done** (implemented and tested),
**planned (Phase N)**, **accepted** (residual risk, with reason).

## 1. Scope

A public marketing site with a trip-enquiry form, a request-to-book flow and an admin dashboard for a
non-technical owner. Hosted on Cloudflare Workers with D1 (data) and R2 (media). No payments.

What exists today: the prerendered home page (slideshow, map planner, enquiry form) and 404, a health
endpoint, `POST /api/enquiries` writing to D1, the security-header pipeline and the CI gates.
Bookings and the admin are designed ahead of time.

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

| Threat                         | Example                              | Control                                                                                                                                                                                                                                                                                                                                                         | Status                                                                                                            |
| ------------------------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Spoofing / repudiation         | Bot floods enquiries                 | Turnstile verified server-side (single use, 5 s timeout, fails closed). With a real secret, the action must match and `TURNSTILE_HOSTNAMES` must be set, or enquiries switch off; Cloudflare's test keys are refused unless `.dev.vars` sets `ALLOW_TEST_TURNSTILE`. Honeypot; 3 s minimum fill time; the enquiry is validated before the token is spent        | done in code (enquiries); production keys and hostnames set at deploy (`docs/HANDOVER.md`); planned (3, bookings) |
| Denial of service              | Exhausting D1 write quota            | No D1 write before a solved Turnstile token: validation (pure), then Turnstile, then the strict D1 counters (3 per 10 min, 10 per day per visitor; IPv6 per /64; HMAC-hashed). Counters stop updating once a visitor is over the limit. Daily quota breaker (`ENQUIRY_DAILY_LIMIT`, 200) answers 503 and the form offers email; `ENQUIRIES_ENABLED` kill switch | done; the Rate Limiting binding as a cheap first filter waits on confirming it is free on the plan                |
| Tampering                      | Oversized or malformed payloads      | Content-type check (415); 16 KB cap, enforced while streaming (413); Zod `.strict()` schema with length caps; domain rules: NFC, no control characters, known places and interests only                                                                                                                                                                         | done                                                                                                              |
| Tampering (stored XSS)         | `<script>` in a name, shown in admin | The API never echoes input (e2e); text is stored as typed. Bidi controls that disguise text (right-to-left overrides, isolates) are refused in names and messages. Admin: plain-text rendering, no auto-linking, XSS corpus tests                                                                                                                               | partly done; planned (2, admin views)                                                                             |
| CSRF                           | Cross-site form post                 | Astro `checkOrigin` (on) plus our check on every state-changing request to an `origin-check` route: `Sec-Fetch-Site` must be `same-origin` and `Origin` must match exactly. Unit and e2e tests                                                                                                                                                                  | done                                                                                                              |
| Tampering (races)              | Double submit, double booking        | Idempotency key per form fill, unique in D1; a concurrent repeat returns the first reference (contract-tested against D1); guarded transitions with optimistic concurrency for bookings                                                                                                                                                                         | done (enquiries); planned (3, bookings); state machine done                                                       |
| Information disclosure         | Confirmation page by guessable ID    | 128-bit CSPRNG tokens, stored hashed, expiring; short reference codes grant nothing (enquiry references unlock no page and no data)                                                                                                                                                                                                                             | planned (3)                                                                                                       |
| Information disclosure (logs)  | Names, emails or IPs in Workers Logs | Our logs carry only the reference; our code HMAC-hashes IPs before use and never stores them raw; config errors name keys, never values. Tested with a spy logger. Cloudflare's own invocation logs are checked at the first deploy (`docs/HANDOVER.md`)                                                                                                        | done (our code); check at deploy (platform logs)                                                                  |
| Denial of service (config)     | Missing secret breaks the whole site | Enquiry settings are parsed only when an enquiry arrives; if invalid, enquiries switch off (503, email fallback) and the rest of the site is unaffected                                                                                                                                                                                                         | done                                                                                                              |
| Information disclosure         | Errors leak internals                | One error mapper: generic copy plus a correlation ID                                                                                                                                                                                                                                                                                                            | done                                                                                                              |
| Information disclosure (cache) | Personal response cached at the edge | Manifest cache policy; `no-store` forced on anything not public; unknown routes fail closed                                                                                                                                                                                                                                                                     | done                                                                                                              |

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
- **Rate limits key on the visitor's address.** Guests behind one hotel or office network share a
  budget (3 per 10 minutes, 10 per day). An attacker with many addresses is held back by Turnstile,
  not by the per-visitor limit.
- **The daily breaker can be tripped on purpose.** About 20 addresses with paid-for Turnstile solves
  could reach the 200-a-day breaker and switch the form to email-only until 00:00 UTC. Nothing is
  lost (the form offers email), but it would be a nuisance. Raise `ENQUIRY_DAILY_LIMIT` on the paid
  plan, and watch for it once the admin shows daily counts (Phase 2).
- **Rate-limit windows are not pruned yet.** Rows are tiny and only written after a solved token, but
  they accumulate. The scheduled clean-up arrives with the retention job (Phase 2).
- **The public demo keeps no enquiries (ADR-0024).** With `DEMO_MODE=true`, enquiries pass every
  check (validation, Turnstile, rate limits) and are then dropped; the form says so before anyone
  types, and the ticket says nothing was sent. Only the hashed rate-limit counters are written. The
  remaining risk is the opposite mistake: an owner's fork deployed with `DEMO_MODE` still on would
  drop real enquiries. It shows at once (the demo banner, and a ticket saying nothing was sent), and
  `docs/HANDOVER.md` makes `DEMO_MODE=false` a deploy step with a test enquiry to check it.
- **Turnstile outage.** If siteverify cannot be reached, enquiries fail closed (503) and the form
  offers email. Nothing is lost, but nothing reaches D1 either.
- **Retention is not automated yet.** The demo privacy text promises deletion 12 months after an
  enquiry closes; the scheduled job that does it arrives with the admin (Phase 2). The text is marked
  `PLACEHOLDER` until then.
- **The enquiry form's privacy notice is demo copy.** The real notice and policy need the owner's
  details and qualified advice (§11.8).

## Change log

- 2026-11-28 · v0.1 · First draft (Phase 0).
- 2026-11-29 · v0.2 · Slice 1b: enquiry endpoint and D1. DF2 controls for enquiries implemented and
  tested; new rows for logs and configuration; new residual risks.
- 2026-11-30 · v0.3 · Fresh-context review of PR #5. D1 writes now need a solved token; capped
  counters; IPv6 per /64; Turnstile settings fail closed in production; bidi controls refused;
  corrected claims about the quota, hostnames and logs; new residual risks.
- 2026-11-30 · v0.4 · The public demo keeps no enquiries (ADR-0024). Places come from
  `places.config.ts`, still checked server side; the phone field's country picker changes only
  how the client builds the number, which the server still validates (ADR-0026).
- 2026-11-30 · v0.5 · The phone field's flags are third-party SVGs served from our own origin
  (ADR-0026). Supply-chain tampering is held off by a pinned commit, a reviewed SHA-256 that both
  data generators (flags and calling codes) check before writing anything, a generator that refuses any
  SVG with script, handlers, foreign objects, entities or outside links, display only through
  `<img>` (never runs SVG script), and the site CSP on every static file. No new data flows.
