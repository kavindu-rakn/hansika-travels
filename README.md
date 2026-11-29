# Hansika Travels

The website and admin dashboard for a small Sri Lankan travel agency: tours, drivers, airport pickups
and day trips, planned by locals. This is the **public demo**. Brand, content and contact details are
placeholders; the agency's real version lives in a private fork.

**Status:** Phase 1 in progress. The home page has the round-two design (`docs/DESIGN.md`): a photo
slideshow (drawn stand-ins for now) and an island map where you pick places and draw a rough round
trip. The enquiry form, D1 storage and the first deploy come next.

## Stack

Astro 7 on Cloudflare Workers, TypeScript (strict), Tailwind CSS 4, Zod. D1 + Drizzle, R2 and Better
Auth arrive with the features that need them. See `docs/DECISIONS.md` for versions and reasons.

## Getting started

Requires Node.js 24 LTS (24.16+) and pnpm 11 (`corepack enable`).

```sh
pnpm install
git config core.hooksPath .githooks   # secret scan before each commit (needs gitleaks)
pnpm dev                              # local dev server in Cloudflare's workerd runtime
```

| Command             | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `pnpm dev`          | Dev server                                                          |
| `pnpm build`        | Production build (prerenders pages, writes `_headers`)              |
| `pnpm preview`      | Serves the build in workerd, as in production                       |
| `pnpm check`        | Every CI gate: types, lint, format, layers, dead code, tests, build |
| `pnpm test:e2e`     | Playwright smoke and accessibility tests at 360, 768 and 1440 px    |
| `pnpm placeholders` | Lists every placeholder still to replace before handover            |

## Layout

```
src/
  domain/          Pure business rules: value objects, state machines (no framework imports)
  application/     Use cases and ports (interfaces)
  infrastructure/  Adapters: logging, clock; later D1, R2, Turnstile, auth
  interface/       HTTP: route manifest, security headers, CSP, error responses
  ui/              Layouts, components, copy, styles
  server/          Composition root (container.ts) and typed config (env.ts)
  pages/           Astro routes (thin; part of the interface layer)
integrations/      Build-time Astro integrations (brand tokens, static security headers)
tests/             unit, security, e2e
docs/              Decisions, design, threat model, ASVS checklist, runbooks
```

Layer rules are enforced in CI (`.dependency-cruiser.cjs`).

## Docs

`AGENTS.md` (the project brief) · `docs/DECISIONS.md` · `docs/DESIGN.md` · `docs/THREAT_MODEL.md` ·
`docs/ASVS_CHECKLIST.md` · `docs/INCIDENT_RESPONSE.md` · `docs/HANDOVER.md` · `SECURITY.md` ·
`CREDITS.md`
