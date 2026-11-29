# Decisions

Short architecture decision records (ADRs). Newest last. Each one says what we decided, why, and
what would make us revisit it. Locked product decisions live in `AGENTS.md` §3; this file records the
engineering choices made within them.

---

## ADR-0001 · Stack and pinned versions (2026-11-28)

**Decision.** The stack follows `AGENTS.md` §4. Versions resolved on 2026-11-28 (the lockfile is the
source of truth; this table is for humans):

| Package                                 | Version          | Notes                                                             |
| --------------------------------------- | ---------------- | ----------------------------------------------------------------- |
| Node.js                                 | 24.x LTS         | `.nvmrc`. CI uses the latest 24.x. Local needs ≥ 24.16 (ADR-0005) |
| pnpm                                    | 11.9.0           | `packageManager` field                                            |
| astro                                   | 7.4.13           | Vite 8, Rust compiler                                             |
| @astrojs/cloudflare                     | 14.4.9           | Workers, `astro dev` runs in workerd                              |
| wrangler                                | 4.168.0          | `wrangler types` generates `worker-configuration.d.ts`            |
| zod                                     | 4.6.7            |                                                                   |
| tailwindcss / @tailwindcss/vite         | 4.3.5            | CSS-first config, default palette removed                         |
| typescript                              | 6.0.3            | Not 7.x (ADR-0002)                                                |
| @astrojs/check                          | 0.9.12           |                                                                   |
| vitest / @vitest/coverage-v8            | 4.1.12           | Not 5.x (ADR-0003)                                                |
| fast-check                              | 4.11.0           | Property-based tests                                              |
| @playwright/test / @axe-core/playwright | 1.65.1 / 4.14.1  |                                                                   |
| eslint / typescript-eslint              | 10.15.0 / 8.74.0 | `strictTypeChecked` + `stylisticTypeChecked`                      |
| eslint-plugin-security                  | 4.2.1            | `detect-object-injection` off (noise)                             |
| eslint-plugin-jsx-a11y-x                | (removed)        | Removed until React arrives (ADR-0019)                            |
| dependency-cruiser                      | 18.9.0           | Layer rules, no cycles                                            |
| knip                                    | 6.48.0           | Dead code and unused dependencies                                 |
| prettier / prettier-plugin-astro        | 3.10.1 / 1.1.2   |                                                                   |

Fonts, added 2026-11-29 (ADR-0018): `@fontsource/instrument-serif` 5.3.0 and
`@fontsource-variable/atkinson-hyperlegible-next` 5.3.0, both SIL OFL, no install scripts.

Not installed yet (added with the phase that needs them, so knip stays clean): React and
`@astrojs/react`, Drizzle, Better Auth, GSAP, `@cloudflare/vitest-pool-workers`,
`size-limit`, Lighthouse CI, Stryker.

## ADR-0002 · TypeScript 6.0, not 7.0 (2026-11-28)

**Decision.** Pin `typescript@~6.0.3`.
**Why.** TypeScript 7 (the native compiler) is `latest`, but `typescript-eslint@8.74` supports
`<6.1.0` and `@astrojs/check@0.9.12` supports `^5 || ^6`. Type-aware linting is a quality gate, so it
wins. TS 6 also no longer auto-includes `@types/*`, so `tsconfig.json` lists `"types": ["node"]`.
**Revisit** when typescript-eslint and `@astrojs/check` support 7.x.

## ADR-0003 · Vitest 4, not 5 (2026-11-28)

**Decision.** Pin `vitest@^4.1`.
**Why.** `@cloudflare/vitest-pool-workers@0.23` (needed for repository contract tests against real D1
in Miniflare, `AGENTS.md` §10.4) has a peer range of `vitest ^4.1`.
**Revisit** when the pool supports Vitest 5.

## ADR-0004 · pnpm 11 supply-chain settings (2026-11-28)

**Decision.** `pnpm-workspace.yaml` sets:

- `minimumReleaseAge: 4320` (3 days). Versions younger than that are not resolved. pnpm's own default
  is 1 day; most malicious releases are caught and pulled within days.
- `strictDepBuilds: true` with an explicit `allowBuilds` list (today: `esbuild`, `workerd`, both of
  which only download their platform binary). Any other dependency that wants to run an install script
  fails the install until a human reviews it.
- `blockExoticSubdeps: true` (no git or tarball transitive deps), `trustPolicy: no-downgrade`,
  `engineStrict: true`.

CI installs with `--frozen-lockfile`. Dependabot uses the same 3-day cooldown.

## ADR-0005 · ESLint for `.astro` files deferred; scan test meanwhile (2026-11-28)

**Decision.** `eslint-plugin-astro` is not installed yet. `tests/security/source-scan.test.ts` covers
`.astro` files instead: no `set:html`, no raw HTML APIs, no `eval`, no hardcoded phone numbers, and
layer import rules for pages and UI components.
**Why.** Every `eslint-plugin-astro` 3.x release (the line that supports ESLint 10) requires Node
`^24.16.0`; the development machine has 24.12.0. The scan test is plugin-independent and stays after
the plugin arrives (defence in depth).
**Revisit** after the local Node upgrade: add `eslint-plugin-astro` with its `jsx-a11y-strict` config
and raise `engines.node` to `>=24.16.0`.

## ADR-0006 · CSP: Astro hashes, delivered as a real header (2026-11-28)

**Decision.**

- Astro's `security.csp` hashes its own inline scripts and styles into a per-page `<meta>` policy,
  plus the fetch directives in `src/interface/http/csp-policy.ts`.
- **Prerendered pages** are static files that never pass through the Worker. At build time,
  `integrations/static-security-headers.ts` reads every generated page, merges their meta policies,
  adds the header-only directives (`frame-ancestors 'none'`) and writes the full policy plus all base
  security headers into `_headers`. The build fails if no page has a CSP or a line is over
  Cloudflare's 2,000-character limit.
- **On-demand pages** keep Astro's meta tag (fetch directives with hashes), and the middleware adds the
  directives a meta tag cannot carry. Browsers enforce both policies.
- **JSON and binary responses** get `default-src 'none'`.

**Why.** `AGENTS.md` §11.6 asks for a header CSP with no `unsafe-inline`. Astro inlines a small island
runtime script, so a nonce-only header would break hydration, and Astro's CSP has no nonce option.
The Cloudflare adapter does not support Astro's `staticHeaders` feature, so we lift the hashes
ourselves. The hook runs in `astro:build:generated`, before the adapter's `astro:build:done`, which
then appends its own `Cache-Control` rule for `/_astro/*`. Our rule deliberately sets no
`Cache-Control`, so the two never merge into a contradictory value.
**Not done yet.** `Content-Security-Policy-Report-Only` and reporting need a report endpoint, which is a
public POST route with its own rate limiting. The policy is enforced from day one because the site
loads nothing third-party yet. Turnstile origins are added with the enquiry form.
**Revisit** if Astro or the adapter gains header delivery for hashes.

## ADR-0007 · Prerender by default; route manifest is the contract (2026-11-28)

**Decision.** `output` stays `'static'`. A route opts into on-demand rendering with
`export const prerender = false` and must be declared the same way in
`src/interface/routes/manifest.ts`. A CI test fails if a page file is missing from the manifest, an
entry has no page, prerendering disagrees, or an entry breaks an invariant (state-changing methods
need CSRF checks and a rate-limit class; session routes are never cached or indexed; only public GET
pages are prerendered).
**Why.** Static pages cost no Worker CPU (10 ms on the free plan) and keep working if D1 is
unavailable. The manifest makes security properties reviewable in one file.
**Note.** Rate-limit classes are declared now and enforced from the first slice, when the rate limiter
exists. Framework-injected routes (`/_image`) are declared with `source: 'framework'`.

## ADR-0008 · Astro sessions disabled (2026-11-28)

**Decision.** `session: false` in `astro.config.ts`.
**Why.** Better Auth will own admin sessions (stored in D1). Astro's session store would add an
auto-provisioned KV namespace we do not need.

## ADR-0009 · Image service: passthrough for now (2026-11-28)

**Decision.** `imageService: 'passthrough'`.
**Why.** The adapter's default (`cloudflare-binding`) uses the Cloudflare Images binding, an extra
product. Phase 0 has no images.
**Revisit** when stock photos land: switch to `'compile'` (optimised at build time, no runtime cost) and
re-check that `/_image` allows no remote domains.

## ADR-0010 · Relative imports, no path aliases (2026-11-28)

**Decision.** Source files import each other with relative paths.
**Why.** The same modules are loaded by Astro and Vite, Vitest, plain Node (scripts) and the Astro
config loader (integrations). Aliases would need configuring in four places, and one miss fails in a
confusing way. Layers are shallow, so relative paths stay readable.

## ADR-0011 · Framework-mandated locations belong to the interface layer (2026-11-28)

**Decision.** `src/pages/` and `src/middleware.ts` are where Astro requires them. They are part of the
interface layer, stay thin, and delegate to `src/interface/`. The layer rules in
`.dependency-cruiser.cjs` treat them that way. `src/env.d.ts` holds global type declarations.

## ADR-0012 · Brand tokens via a virtual stylesheet (2026-11-28)

**Decision.** `integrations/brand-tokens.ts` turns `brand.palette` from `brand.config.ts` into
`--brand-*` custom properties, served as `virtual:brand-tokens.css`. Tailwind's `@theme inline` maps
semantic tokens (`--color-paper`, `--color-ink`, and so on) to them.
**Why.** A rebrand edits one config file (`AGENTS.md` §12). A bundled stylesheet needs no inline
`<style>`, so the CSP stays `style-src 'self'`. Colours are validated as `#RRGGBB`, so a typo fails
the build.

## ADR-0013 · GitHub Actions pinned to commit SHAs (2026-11-28)

**Decision.** Every third-party action is pinned to a full commit SHA, with the version in a comment.
Workflows default to `permissions: contents: read` and elevate per job. Dependabot keeps the pins
current.

| Action                           | Version | Commit                                   |
| -------------------------------- | ------- | ---------------------------------------- |
| actions/checkout                 | v7.0.1  | 3d3c42e5aac5ba805825da76410c181273ba90b1 |
| actions/setup-node               | v7.1.0  | 949feb2413d6458794dcd2491c4babbbce0c15c1 |
| pnpm/action-setup                | v6.1.1  | 73e46992e05b19abd31f2f3c20e0e7370d762115 |
| actions/upload-artifact          | v7.0.2  | cf430e030ddbb5b0abf93d22962f4752f3646cd9 |
| github/codeql-action             | v4.39.5 | 915412ff23e8b7659517e607487dbeae018f2934 |
| gitleaks/gitleaks-action         | v3.0.0  | e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e |
| actions/dependency-review-action | v5.0.1  | bbc44d14a204704ccc493733616cd1e93a0321ec |
| google/osv-scanner-action        | v2.7.1  | 32d3cd482bdadfb38b186c0ad1b031902d55d932 |
| ossf/scorecard-action            | v2.6.0  | 23f22cd43608bae7a1f1fa2603d7314dee9538a5 |

## ADR-0014 · HSTS without `preload` (2026-11-28)

**Decision.** `Strict-Transport-Security: max-age=63072000; includeSubDomains`, no `preload`.
**Why.** Preloading is hard to undo. Add it only once the production domain is final and every
subdomain is known to serve HTTPS (`AGENTS.md` §11.6). On `*.workers.dev`, `includeSubDomains` only
covers subdomains of our own Worker hostname.

## ADR-0015 · Postcard theme dropped; map-led magazine direction (2026-11-29)

**Decision.** `AGENTS.md` §3 "Look and feel", "Motion" and "Imagery", §7 and §8 are updated after
round-one feedback from Kronoz. The vintage postcard concept is gone. The site becomes a map-led
travel magazine: the visitor picks places and only then does a route draw through them; tour and
journal pages use editorial layouts. Motion must carry meaning. Fonts narrow to Instrument Serif (the
wordmark) and Atkinson Hyperlegible Next (everything else). The detailed proposal, "Island Atlas",
is in `docs/DESIGN.md` and still needs approval.
**Why.** Kronoz kept specific parts of round one (B's route and map, its wordmark and body fonts and
blues, C's train illustration style and ticket stub) and rejected the beige, the postcard theme,
typical AI-generated font choices, invented labels and dark palettes. His reference sites and his
review of other travel sites both point to clarity, speed and readability over decoration.
**Open.** `brand.config.ts` colours and the interim fonts change once round two is approved. (The
WebGL moment, open here at first, was dropped in ADR-0017.)

## ADR-0016 · Photo slideshow hero; routes follow road corridors (2026-11-29)

**Decision.** The home page opens on a slideshow of large photos, with the map in the next section.
Route lines are drawn along a coarse graph of main-road corridors, smoothed leg by leg, and always
labelled as a rough sketch. Details are in `docs/DESIGN.md` ("Hero slideshow", "Routes").
**Why.** Kronoz chose photos first. In the round-two mockup he spotted a route crossing the sea and
pointed out that real routes change all the time (traffic, weather, detours, tired guests skipping
a stop), so the line is for shape, not navigation. A road graph keeps lines on land without needing a
routing service, and the honest label avoids promising a road we cannot guarantee.
**Consequences.** The slideshow is the one self-moving element on the site that the visitor did not
trigger, so it carries a pause button, stops on interaction and stays still under reduced motion
(WCAG 2.2.2). When the map is built, a unit test must keep every corridor and every stop-to-stop
route inside the island outline.

## ADR-0017 · No WebGL or 3D moment (2026-11-29)

**Decision.** The "one cinematic WebGL moment" is removed from `AGENTS.md` (§4 tech stack, §6 Phase 5,
§7 motion and performance budgets, §11.6). three.js and react-three-fiber will not be installed.
Adding any 3D library needs the builder's say-so.
**Why.** Kronoz dropped it. It is decoration that costs visitors time and data, which is exactly what
his review of other travel sites criticised. The map is the showpiece instead.
**Consequences.** The lazy 3D bundle budget (about 400 KB gzipped) is gone. The "lite" motion tier now
just means fewer and shorter effects on weak devices or with Save-Data. The CSP no longer needs to
allow for a WebGL library.

## ADR-0018 · Round two approved; first front-end slice built (2026-11-29)

**Decision.** Kronoz approved the round-two direction. Slice 1a builds it into the site:

- **Tokens.** `brand.config.ts` carries the nine round-two colours (`paper`, `surface`, `fg`,
  `muted`, `blue`, `deepBlue`, `sea`, `route`, `hill`). `global.css` maps them to Tailwind with
  `@theme static`, because component styles use the variables directly, not only through utilities.
- **Fonts.** Self-hosted from Fontsource: Instrument Serif (latin subset, wordmark only) and Atkinson
  Hyperlegible Next (variable). Versions are in ADR-0001.
- **Routing in the domain.** `src/domain/journey/` holds a road graph with every shortest path
  precomputed (Floyd–Warshall) and a round-trip planner: exact up to eight stops, nearest neighbour
  plus 2-opt above that, then "visit a stop on the way" so a plan never passes a stop and doubles back
  to it. Pure TypeScript with typed errors, unit and property tests (exact order checked against
  brute force).
- **Map and illustrations in the UI layer.** Map data, the projection and the corner-cutting smoothing
  live in `src/ui/map/`. Scenes are plain data (`src/ui/illustrations/`) that `SvgScene.astro` renders
  at build time, so no illustration code ships to the browser. A unit test keeps every corridor and
  every stop-to-stop route inside the island outline.
- **Scripts.** The slideshow and planner are small TypeScript modules in `src/ui/scripts/`, linted and
  type-checked like the rest. They build DOM with `createElement` and `textContent` (the source scan
  bans `innerHTML`). Without JavaScript the first photo shows and the place list still works.

**Why.** It keeps business rules testable and out of components (`AGENTS.md` §10), and keeps the CSP
hash-only: no inline styles or scripts are added.
**Not done yet.** The enquiry step (dates, party, contact), D1, Turnstile, rate limiting and the
ticket confirmation are slice 1b. Real photos and the Natural Earth outline need the builder's OK to
download (both are marked `PLACEHOLDER`). Navigation links join the header as their pages arrive.

## ADR-0019 · JSX accessibility linting returns with React (2026-11-29)

**Decision.** `eslint-plugin-jsx-a11y-x` is removed for now. It comes back, with its strict config,
in the same change that adds the first React island and `.tsx` file.
**Why.** OSV-Scanner flagged a medium-severity denial of service in `minimatch` 10.2.6
(GHSA-g3hv-75wg-m249, fixed only in 11.0.1), which only this plugin pulled in, and the plugin has
no release on `minimatch` 11 yet. The project has no JSX today, so the plugin checked nothing; dropping
it beats carrying a version override. It was a development tool and never shipped to the site.
**Meanwhile.** Accessibility is still covered by axe in the Playwright suite (every page, three
widths) and by `tests/security/source-scan.test.ts`.

## ADR-0020 · `@types/node` follows the Node version we run (2026-11-29)

**Decision.** `@types/node` stays on the major version that matches `.nvmrc` (Node 24 LTS).
Dependabot ignores its major updates; minor and patch updates still arrive.
**Why.** Types for a newer Node would let code use APIs that the runtime (Node 24 in CI and local
tooling) does not have, and the compiler would not catch it. Dependabot's first PR proposed 24 to 26
and was closed for this reason.
**Revisit** when `.nvmrc` moves to the next Node LTS: bump `@types/node` in the same change.

## ADR-0023 · Roadmap from milestones and issues, rebuilt by a workflow (2026-11-29)

(ADR-0021 and ADR-0022 are taken by the enquiry form, PR #5.)

**Decision.** Each phase in `AGENTS.md` §6 is a GitHub milestone, and each slice or task is an issue
in it. The pinned Roadmap issue (#6) is rewritten by `.github/workflows/roadmap.yml`, which runs
`scripts/roadmap.ts` on issue, milestone and pull request events, on pushes to `main`, daily and on
demand. Status is derived, never typed: closed is done; an open same-repo PR that closes the issue
(or the `in progress` label) is in progress; the `needs Kronoz` label is waiting on the builder; the
rest of the current phase is next. `docs/ROADMAP.md` explains the rules and holds no status.
**Why.** Kronoz wants to see status at a glance without anyone remembering to update a document.
Hand-written status drifts: the README status line and the `AGENTS.md` header had both fallen behind.
A generated file in the repo would need a commit for every change on a protected `main`, so the live
view is an issue. A Projects board was not chosen: it needs an extra token scope and automations set
up by hand, and its "in progress" column is moved by hand.
**Safety.** This is the only job with `issues: write`. It always checks out the default branch, never
a pull request's code, and skips fork and Dependabot pull requests, whose tokens are read-only.
Fork PRs never count as in progress, issues without a milestone are counted but not listed by
title, and titles are escaped so they cannot inject HTML or @-mentions. It adds no third-party
action: it reuses the pinned actions from CI (ADR-0013).
**Revisit** if the repo outgrows 20 milestones or 100 issues in one milestone (the script fails
loudly rather than show wrong numbers), or if a board view becomes worth its setup.
