# Hansika Travels

The website and admin dashboard for a small Sri Lankan travel agency: tours, drivers, airport pickups
and day trips, planned by locals. This is the **public demo**. Brand, content and contact details are
placeholders; the agency's real version lives in a private fork.

**Status:** see the [Roadmap](https://github.com/kavindu-rakn/hansika-travels/issues/6), rebuilt
automatically from issues and pull requests: what is done, in progress and next in each phase.
`docs/ROADMAP.md` explains the phases.

The home page has the round-two design (`docs/DESIGN.md`): a photo slideshow (drawn stand-ins until
the photos arrive), an island map where you pick places and draw a rough round trip, and a
three-step trip enquiry that saves to D1 and hands back a reference on a torn ticket. The public
demo keeps no enquiries (ADR-0024); the places on the map are listed in `places.config.ts`.

## Stack

Astro 7 on Cloudflare Workers, TypeScript (strict), Tailwind CSS 4, Zod, D1 + Drizzle, Cloudflare
Turnstile. R2 and Better Auth arrive with the features that need them. See `docs/DECISIONS.md` for
versions and reasons.

## Getting started

Requires Node.js 24 LTS (24.16+) and pnpm 11 (`corepack enable`).

```sh
pnpm install
git config core.hooksPath .githooks   # secret scan before each commit (needs gitleaks)
cp .dev.vars.example .dev.vars        # then set IP_HASH_SECRET to a random 64-character hex string
pnpm db:migrate:local                 # creates the local D1 database from drizzle/
pnpm dev                              # local dev server in Cloudflare's workerd runtime
```

Locally the enquiry form uses Cloudflare's published Turnstile **test** keys, which always pass. Without
`.dev.vars` the site still runs, and the form says it can't send and offers email instead.

| Command                 | What it does                                                           |
| ----------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`              | Dev server                                                             |
| `pnpm build`            | Production build (prerenders pages, writes `_headers`)                 |
| `pnpm preview`          | Serves the build in workerd, as in production                          |
| `pnpm check`            | Every CI gate: types, lint, format, layers, dead code, tests, build    |
| `pnpm test:workers`     | Repository contract tests against a real local D1, inside workerd      |
| `pnpm test:e2e`         | Playwright journeys, accessibility and headers at 360, 768 and 1440 px |
| `pnpm db:generate`      | Writes a new migration to `drizzle/` after a change to the schema      |
| `pnpm db:migrate:local` | Applies migrations to the local D1 database                            |
| `pnpm placeholders`     | Lists every placeholder still to replace before handover               |

Stop `pnpm dev` before `pnpm test:e2e`: Playwright reuses a server already on port 4321, and only the
production build serves the real security headers.

## Layout

```
src/
  domain/          Pure business rules: value objects, state machines, the enquiry (no framework imports)
  application/     Use cases and ports (interfaces)
  infrastructure/  Adapters: D1 repositories, rate limiter, Turnstile, crypto, logging, clock
  interface/       HTTP: route manifest, security headers, CSP, origin check, endpoints
  ui/              Layouts, components, copy, styles, browser scripts
  server/          Composition root (container.ts) and typed config (env.ts)
  pages/           Astro routes (thin; part of the interface layer)
drizzle/           SQL migrations, generated from src/infrastructure/db/schema.ts
integrations/      Build-time Astro integrations (brand tokens, static security headers)
tests/             unit, contract, security, e2e
docs/              Decisions, design, threat model, ASVS checklist, runbooks
```

Layer rules are enforced in CI (`.dependency-cruiser.cjs`).

## Docs

`AGENTS.md` (the project brief) · `docs/ROADMAP.md` · `docs/DECISIONS.md` · `docs/DESIGN.md` ·
`docs/THREAT_MODEL.md` · `docs/ASVS_CHECKLIST.md` · `docs/INCIDENT_RESPONSE.md` ·
`docs/HANDOVER.md` · `SECURITY.md` · `CREDITS.md`
