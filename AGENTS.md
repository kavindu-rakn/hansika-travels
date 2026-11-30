# Hansika Travels: Master Brief for AI Coding Agents

> Works as `CLAUDE.md` or `AGENTS.md`. If both exist, keep `AGENTS.md` as the source of truth and make `CLAUDE.md` contain only `@AGENTS.md`.
> Last updated: 2026-11-29 · Owner: kvn · Status: live in the pinned Roadmap issue (`docs/ROADMAP.md`)

Read this whole file at the start of every session. It is the contract for the project. If a human tells you something in chat that conflicts with it, the human wins: do what they say, then update this file and `docs/DECISIONS.md`.

---

## 1. Mission

Build the website for **Hansika Travels**, a small Sri Lankan travel agency run by kvn's father. The brand name is provisional and a rebrand is possible.

The site has two jobs, weighted equally:

1. **A real business tool.** Foreign tourists browse tours, send trip enquiries and request bookings. The owner manages everything from a simple admin dashboard.
2. **A portfolio showpiece.** It must look and feel hand-made, memorable and technically impressive. It must NOT look like a typical AI-generated or template site.

Context that shapes every decision:

- The owner has supplied no logo, copy, photos, prices or contact details. Everything is placeholder until handover. Build freely now and tailor it to the owner's real needs later.
- The code lives in a **public demo repo**. The owner's real version will be a **private fork** with real branding, content and secrets.
- The builder is a developer who is learning in public and wants a live demo fast, then polish.

## 2. Non-negotiables

1. **Nothing may freeze.** No component may pause, sleep, archive or expire from inactivity. **No Supabase.** The builder's earlier sites froze because free-tier projects get paused after a week of low activity. Do not add keep-alive ping hacks or cron jobs to dodge a pause. Pick infrastructure that does not have the problem.
2. **$0 now, upgradeable later.** Everything runs on free tiers today. Moving to a paid tier (the owner pays later) must be a config or plan change, never a rewrite.
3. **English only.** No i18n framework. Still keep user-facing copy in content modules or data, not buried in JSX.
4. **No payment gateway yet.** Stripe does not operate in Sri Lanka, and the gateway choice is postponed. Build the booking frontend and a `PaymentProvider` interface only (see §5).
5. **Never invent business facts.** This covers phone numbers, addresses, the agency's city, prices shown as real, licence or registration numbers, awards, years in business, staff names, testimonials, review scores and visitor counts.
   - Use clearly flagged placeholders. In code, mark them `PLACEHOLDER`. In data, set `isPlaceholder: true`. The demo UI shows a discreet "Demo content" notice.
   - Never hardcode a made-up phone or WhatsApp number, because it might belong to a real person. Read contact details from `brand.config.ts`. When a value is unset (demo mode), the UI explains what would happen instead of linking anywhere. Use `example.com` addresses for placeholder email.
6. **Never invent facts about places.** Opening times, seasons, entry fees and distances must come from reliable sources or stay vague. Wildlife and weather claims especially must be cautious and honest.
7. **Originality and licensing.** Do not copy an existing website, brand, logo, poster, postcard or artwork. Illustrations are original and drawn in code. Photos are free-licence stock only (Unsplash or Pexels), self-hosted, and credited in `CREDITS.md` and on a credits page. AI-generated imagery was not chosen, so do not use it without asking.
8. **Public-repo hygiene.** No secrets, no real customer data, no father's personal or business details. Commit `.env.example` and `.dev.vars.example` only.
9. **Ask before you:** add any paid service, change a locked decision in §3, touch real owner data, delete data, or point a production domain at the site.
10. **Security and code quality are acceptance criteria, not a later phase.** Every feature ships with its security controls, tests and documentation, or it is not done. Follow §10 (architecture, design patterns, quality gates) and §11 (security by design) on every change.

## 3. Locked decisions

| Topic | Decision |
|---|---|
| Purpose | Real tool and portfolio showpiece, equal weight |
| Audience | Foreign tourists visiting Sri Lanka (inbound). English only, because the owner only speaks English |
| In scope | Trip enquiry builder · Admin dashboard · Booking **frontend** (no payments) · WhatsApp click-to-chat · Travel journal/guides |
| Bookable | Fixed tour packages · Custom trips (from enquiry) · Chauffeur / car hire · Airport transfers and day trips |
| Not in scope | Payment gateway · Multi-language · Currency converter · Live weather · Push notifications (email/WhatsApp) · Reviews system. These were deliberately left out. Do not build them unless asked |
| Look and feel | **Map-led travel magazine**: a clean, fast, readable site built around an island map the visitor draws their own trip on, with editorial tour and journal pages. The vintage postcard theme was dropped on 2026-11-29 (§7, `docs/DESIGN.md`) |
| Motion | Cinematic where it carries meaning (the route drawing through the visitor's picks, the booking confirmation), never decoration that costs the visitor time. Fallbacks for weak devices. No WebGL or 3D moment (dropped 2026-11-29) |
| Imagery | Free stock photos (sharp, properly sized, never low-quality video) plus original code-drawn SVG illustration in the layered "hill-country train" style |
| Backend | The most reliable option that never freezes (§4). The builder delegated this choice |
| Budget | Free now, owner pays later |
| Timeline | **Live demo ASAP, polish later.** Deploy the first thin slice early and keep it live |
| Brand | Keep "Hansika Travels" for now. The brand must be swappable from one config file plus asset replacement |
| Admin user | The owner, who is **non-technical**. Notifications are **dashboard only** |
| Repo | Public demo repo plus a private fork for the owner's real version |
| Voice | **Warm local friend** (§8) |
| Security | Security by design from the first commit. Target **OWASP ASVS 5.0 Level 2** for the admin, authentication and all personal data, and Level 1 or better everywhere else (§11). Every measure and practice in §11 is in scope |
| Code quality | Layered architecture with explicit ports and adapters, purposeful design patterns, strict TypeScript, and quality gates enforced in CI (§10) |

## 4. Tech stack

Recommended stack, with reasons. **Before installing or using any library, check its current docs.** Your training data may be outdated, and Cloudflare, Astro and Better Auth APIs have changed recently. Record the exact versions you pin in `docs/DECISIONS.md`.

| Layer | Choice | Why |
|---|---|---|
| Framework | **Astro** with the Cloudflare adapter (`@astrojs/cloudflare`), TypeScript strict | Content-heavy site, ships little JS by default, interactive "islands" only where needed |
| Interactive UI | **React** islands | Biggest ecosystem for GSAP, maps and admin UI, and the most hireable skill |
| Hosting | **Cloudflare Workers** (static assets plus on-demand rendering) | Does not sleep. Previews per PR |
| Database | **Cloudflare D1** (SQLite) with **Drizzle ORM** and drizzle-kit migrations | No inactivity pause in the docs or pricing I checked. Typed queries |
| Files | **Cloudflare R2** for admin-uploaded images | Free tier includes 10 GB and no egress fees |
| Auth | **Better Auth** with the Drizzle adapter on D1 | Runs on Workers and works with D1 through Drizzle or Kysely. Do not hand-roll auth |
| Spam | **Cloudflare Turnstile** plus server-side rate limiting on all public forms | Free and privacy-friendlier than CAPTCHAs |
| Validation | **Zod** on every server input | One schema shared by client and server |
| Styling | **Tailwind CSS** plus CSS custom properties for design tokens | Tokens enable the brand swap. Do not ship the default shadcn look |
| Animation | **GSAP** + ScrollTrigger (check current licence terms), optional Lenis smooth scroll, View Transitions | Scroll storytelling and SVG route drawing |
| Maps | A **custom hand-drawn SVG island map** as the main navigation. Leaflet or MapLibre only for a detailed route map if needed | The map is the star. If you use tile maps, check the tile provider's usage policy and attribution rules |
| Content | Astro content collections (Markdown in the repo) for the **journal** in v1 | Free and fast. Admin editing of journal posts is a later phase |
| Tests | Vitest, Playwright (smoke and screenshots at 360/768/1440), axe for accessibility, Lighthouse CI budgets | |
| Tooling | pnpm, ESLint, Prettier, GitHub Actions (typecheck, lint, test, build), Dependabot | |
| Analytics | Cloudflare Web Analytics or similar privacy-friendly analytics, no cookie banner needed | |
| Fonts | Self-hosted (Fontsource), open licences only | Speed and privacy |

Platform facts to design around (verify against current docs):

- **D1 free tier:** daily row-read and row-write limits, a 500 MB per-database cap, and **queries fail once the daily limit is exceeded** (reset at 00:00 UTC). Free tier is generous for one small agency, but the code must degrade gracefully (§5).
- **Workers Free** allows only about 10 ms of CPU time per invocation. Keep SSR light, prerender what you can, and cache at the edge.
- **Workers Paid** is the upgrade path (minimum around $5/month) and lifts these limits.
- **Bindings access** differs across Astro adapter versions (older `Astro.locals.runtime.env`, newer `cloudflare:workers` import). Follow the docs for the version you install.

## 5. System design (rendering, data, integrations)

**Rendering strategy**
- Marketing and story pages are prerendered. The postcard hero and map journey are static shell plus islands.
- Tours, services and journal listings come from D1 (tours and services) or content collections (journal). Render them on demand with **edge caching** (`Cache-Control` with `s-maxage` and `stale-while-revalidate`, or the Cache API). Purge the relevant cache keys when the admin saves a change.
- `/admin` and `/api` are on-demand, `noindex`, behind auth middleware.

**Graceful degradation (this is the "never freezes" feature, so treat it as a core requirement)**
- If D1 errors, including daily-limit errors, public pages serve the last cached copy, or a build-time snapshot of published tours as a fallback.
- If the enquiry API fails, the form falls back to WhatsApp or mailto (using `brand.config.ts`), and says so in the warm-friend voice. Never lose a visitor's message silently.
- Never show a raw error. Every failure state has designed copy.

**Data model (D1)**: `users`, `sessions`, `accounts` (Better Auth) · `places` (regions and destinations with map coordinates) · `tours` · `tour_days` · `tour_stops` · `services` (chauffeur, transfers, day trips) · `media` · `enquiries` (status: new → seen → replied → closed → archived; payload JSON; internal notes) · `enquiry_events` · `bookings` (kind, item ref, dates, party size, contact, status: requested → confirmed / declined / cancelled; `payment_status` defaults to `unpaid`) · `site_settings` · `audit_log`.
- IDs are ULIDs or nanoids. Timestamps are UTC integers. Money is integer minor units plus a currency code. Soft-delete (archive) instead of hard delete.

**Notifications**: define a `Notifier` interface. Ship only `DashboardNotifier` now (unread counts, badge, and a tab title like `(3) Hansika Admin`). Email and WhatsApp implementations are out of scope but must be addable without refactoring.

**Payments**: define a `PaymentProvider` interface (`createCheckout`, `verifyWebhook`, etc.). Ship only a `ManualPaymentProvider`: the booking ends as a **request to book**, and the agency confirms and arranges payment directly. Do not integrate a gateway. Stripe is unavailable in Sri Lanka. Local candidates exist (for example PayHere, WebXPay, DirectPay, Genie). The owner will choose later, after checking supported currencies, foreign-card acceptance and fees.

**WhatsApp click-to-chat** uses `https://wa.me/<number>?text=<prefilled, URL-encoded>` with the number from `brand.config.ts`. Prefill the tour name or enquiry summary.

## 6. Pages, features and build phases

Work in thin vertical slices. **Deploy after the first working slice** and keep the public URL alive throughout.

**Phase 0: Foundation.** Repo, tooling, CI, Cloudflare project and bindings, `brand.config.ts`, design tokens, layout shell, seed data (flagged placeholders), `docs/DECISIONS.md`, `docs/DESIGN.md`, `CREDITS.md`, plus the security and quality foundation: `docs/THREAT_MODEL.md`, `docs/ASVS_CHECKLIST.md`, the layered folder structure with enforced import rules (§10), a typed `env.ts`, the security-header middleware, the route manifest, the CI security gates and the PR template (§11). **These gates are active from the first commit, and every later phase carries its own security acceptance criteria.** Before deep design work, write three short art-direction options in `docs/DESIGN.md` (type, palette, one key composition each) and ask Kronoz to pick. (Round one done 2026-11-28; none was picked whole. Round two is in `docs/DESIGN.md`.)

**Phase 1: Live demo (public site v0.1).**
- Home: a photo slideshow with the headline, then the island map, where picking places starts the trip enquiry
- Tours list (filter by region via the map) and tour detail (magazine layout, numbered days, the tour's own route on a map)
- Services: chauffeur/car hire, airport transfers, day trips
- Our story (placeholder), Contact, WhatsApp button
- **Trip enquiry builder:** multi-step (regions, dates, party, interests, contact), saved to D1, Turnstile-protected, confirmation in voice
- In-voice 404, SEO basics (metadata, sitemap, JSON-LD for the travel agency and tours), "Demo content" notice, performance budgets

**Phase 2: Admin dashboard v1** (§9). Login · Enquiries inbox · Tours CRUD with image upload to R2 · Services CRUD · Site settings · Bookings list.

**Phase 3: Booking frontend.** Request-to-book flows for packages, custom trips (enquiry → quote → accept), chauffeur/car hire, and transfers/day trips. Booking summary, confirmation page with a reference code, admin booking management. `PaymentProvider` interface with the manual provider only.

**Phase 4: Journal and guides.** Markdown posts via content collections, listing and post pages, SEO.

**Phase 5: Polish.** Page transitions, performance tuning on throttled devices, full accessibility audit, optional public **demo admin** (seeded account with data reset nightly by a Cron Trigger; check current free-tier cron support).

**Phase 6: Handover and fork.** Brand swap, real content, domain, owner-owned Cloudflare account, backups (D1 Time Travel plus a scheduled export to R2), move to a paid plan if needed, choose and integrate a payment gateway, legal pages (privacy policy, terms).

## 7. Design direction

**Status (2026-11-29).** Round one (postcard, survey map, magazine) was not picked as a whole. The postcard theme is dropped. Round two, "Island Atlas", is proposed in `docs/DESIGN.md` and waits for Kronoz's approval. Until then, this section holds the agreed constraints and `docs/DESIGN.md` holds the detail.

**Concept: a clean, fast travel magazine built around a map you draw your own trip on.** The home page opens on a slideshow of large photos (several, changing slowly on their own or by hand, with a pause button), and the island map is the next section down and the main way into planning. Visitors pick the places they want to see, and only then does a route draw itself through their picks, presented as a rough sketch we will adjust with them. A route shown before they choose would read as "the only trip they do". Routes follow main-road corridors so they never cross the sea, and are always labelled as rough: the real road changes with traffic, weather, detours and how the guests feel on the day. Tour and journal pages read like a good travel magazine: big type, sharp imagery, captions, numbered days and generous whitespace. Visitors' time matters more than decoration: the owner's research found that most hotel and travel sites bury the useful parts under low-quality hero videos, poor contrast and ornament nobody asked for.

What it is made of:
- **Map:** a custom SVG island is the navigation and the start of the trip enquiry. Paper-like ground, blue sea, contour lines in the hills, labels in the body font. Tour pages show that tour's own route. Source the outline from public-domain data (for example Natural Earth), simplify it, and record the source in `CREDITS.md`.
- **Illustration:** original SVG scenes in the layered style of the round-one hill-country train (flat overlapping hills, dotted tea rows, clean silhouettes), in a limited blue palette, colours via CSS variables. Candidate scenes: the train on a viaduct, tea hills, the coast, stilt fishermen, a tuk-tuk, a stupa, an elephant, a leopard.
- **Photography:** free-licence stock, sharp and properly sized. No hero video.
- **Editorial storytelling:** big type, asymmetric grids, pull quotes, magazine-style captions, numbered days on tour pages, generous whitespace.
- **Ticket stub:** used once, meaningfully. When a request is sent, the confirmation is a ticket whose stub tears off to hand the visitor their reference code. It plays once, needs no click and is never used as decoration elsewhere.

**Anti-slop rules.** Avoid all of these:
- Purple or blue gradient heroes, and glassmorphism card grids
- Centred text over a stock photo with a gradient
- The "Why choose us" three-icon row with generic line icons
- Identical rounded-card grids repeated down the page
- Inter, Roboto or system-only typography
- Emoji as icons, lorem ipsum, and fake stats like "10,000+ happy travellers"
- The default look of any component library
- Every section having the same composition: each major section gets its own layout
- Beige or cream grounds, dark "ink" colour-block themes, and glossy dark themes
- Monospace or typewriter labels, letter-spaced uppercase labels, handwriting fonts, and the serif headline with an italic coloured phrase
- Invented labels that mean nothing to a visitor ("Sheet 1", "Plate 1", "Vol. 2")
- Hero videos, autoplaying video or sound, and any effect that makes the visitor wait for decoration's sake (the hero photo slideshow is the one exception, specified in `docs/DESIGN.md`)
- Text placed straight on a photo: headlines over photos sit on a solid panel
- Thin or light text, low contrast over images, and navigation that is hard to read

**Tokens** (proposed in `docs/DESIGN.md`; final once round two is approved)
- Palette: cool paper `#F3F4F0`, white `#FFFFFF`, text `#15212B`, muted text `#4A5763`, blue `#1D5C8A`, deep blue `#123E5F`, sea `#DCE8EE`, route `#B6452A`, hill lines `#6E8F5E`. Contrast ratios are listed in `docs/DESIGN.md`.
- Type: Instrument Serif for the wordmark only. Atkinson Hyperlegible Next for everything else, headlines included. Self-host, open licences only.

**Motion**
- Every animation must tell the visitor something or be something they asked for: the route draws once they have picked places, the stub tears once their request is in, a map pin answers a tap, and the hero photos change slowly (pausable, still under reduced motion). Nothing moves just to look busy.
- GSAP ScrollTrigger may drive scroll storytelling on editorial pages. Draw routes with `stroke-dasharray` and `stroke-dashoffset`. Animate transforms and opacity only.
- **No WebGL or 3D.** The "cinematic WebGL moment" was dropped on 2026-11-29 (ADR-0017): it would be decoration that costs visitors time and data. That effort goes into the map instead. Do not add three.js or another 3D library without asking.
- Three tiers: **full**, **lite** (fewer and shorter effects, for weak devices or `Save-Data`, detected with `navigator.hardwareConcurrency` and `navigator.deviceMemory`) and **reduced** (no motion). Respect `prefers-reduced-motion` everywhere.
- Heavy SVG filters (grain via `feTurbulence`) only on a few layers, with a pre-rendered grain-tile fallback for mobile.

**Performance budgets** (many tourists will be on phones with patchy connections)
- Mid-range phone on 4G: LCP under 2.5 s, CLS under 0.1, no long main-thread tasks during scroll
- First-view JavaScript around 150 KB gzipped or less, excluding lazy chunks. Treat this as a target to measure against.
- Test with 4x CPU throttling and Slow 4G. Pause offscreen animations. Use responsive images and modern formats.

**Accessibility:** WCAG 2.2 AA. Full keyboard support, styled focus states, semantic HTML, alt text, labelled forms, a text alternative for the map (a list of stops), sufficient contrast over textures.

## 8. Voice: warm local friend

We are locals who know the island and want you to have a good time. Write in first-person plural for the agency ("we") and second person for the visitor ("you").

- Conversational, specific, a little cheeky. Short sentences. Concrete sensory detail.
- Honest. Say when something is crowded, hot or rainy ("Honestly? Skip midday."). Never overpromise or guarantee.
- Never promise what we cannot control: seats, weather, wildlife sightings, crowds, train times. Round one's "Window seat. Trust us." is the example of what not to write.
- Ban brochure clichés: "hidden gem", "paradise", "unforgettable", "bucket list", "immerse yourself", "nestled", "tapestry", "authentic" as a selling point.
- Local words (ayubowan, kottu and similar) sparingly, always understandable in context, never caricature or exoticising.
- Microcopy, errors, empty states and the 404 are all in voice. The 404 should feel like the page took a wrong turn on the road.
- **Admin copy is different:** plain, calm, direct, with no jokes and no jargon. The owner is busy and non-technical.

Reference lines (extend in this register):
- Hero: *Come see the island the way we do.*
- Tour card (Sigiriya): *Sigiriya is best before 7am, trust us. We'll get you up the rock ahead of the tour buses, with a flask of tea and a driver who knows a great kottu spot for after.*
- Enquiry sent: *Got it! We'll message you within a day to sort out the details.*

**Placeholder content:** seed 8 to 10 illustrative tours (for example a Sigiriya dawn day trip, the hill-country train, the south coast and Galle, a safari day, a cultural-triangle multi-day, a tea-country stay, the east coast, a Colombo day). Keep claims general or verified, and flag all prices as **sample**.

## 9. Admin dashboard: rules for a non-technical owner

- Plain-language labels. Big tap targets. He will likely use a phone, so mobile-first.
- One primary action per screen. Confirm destructive actions. Archive instead of delete, with undo.
- Autosave drafts. Preview before publishing. Empty states explain what to do next.
- Image upload: drag and drop, auto-resize to a sensible size and WebP **client-side before upload** (this also strips EXIF/GPS metadata), and prompt for alt text.
- **Enquiries inbox** shows what matters at a glance: name, trip, dates, party size, status. One-tap contact buttons: call, WhatsApp reply (`wa.me`), email. "Mark as replied". Internal notes.
- **Dashboard-only notifications:** unread badge, tab-title count, refresh on window focus plus a light poll (around 60 s) only while the tab is visible. No push notifications.
- Status chips use text plus colour, never colour alone. Sign-in is passkey-first with a simple fallback (§11.3). Password reset is a developer-run script documented in `docs/HANDOVER.md`, so there is no email-reset attack path.
- Calm, lighter treatment of the brand. Not the full public-site design. `noindex`.

## 10. Architecture, design patterns and code quality

### 10.1 Principles
- **Dependencies point inward:** `interface → application → domain`. `infrastructure` implements the ports that `application` defines. The domain layer is pure TypeScript with no framework, platform or I/O imports (Zod is allowed for value-object parsing).
- **Enforced by tooling, not goodwill:** layer rules live in dependency-cruiser (or ESLint boundaries) and fail CI when broken, including circular imports.
- **Parse, don't validate.** Raw input becomes branded value objects (`Email`, `PartySize`, `Money`, `Slug`, `EnquiryId`) at the boundary. Inside the system the types guarantee validity.
- **Make illegal states unrepresentable.** Use discriminated unions (for example `Bookable = Package | CustomTrip | Chauffeur | Transfer`) and exhaustive `switch` with an `assertNever` helper.
- **Errors:** expected failures return a `Result<T, DomainError>`. Unexpected failures throw. One central error mapper turns them into safe responses with a correlation ID.
- **No global mutable state or singletons.** Workers bindings are per request, so a composition root `createContainer(env, ctx)` builds dependencies per request and passes them in explicitly. Time and randomness are injected (`Clock`, `IdGenerator`).
- Immutable data and pure functions by default. Side effects live at the edges.
- Ubiquitous language: Enquiry, Booking, Tour, Stop, Place, Service. Use cases are named as verbs (`SubmitEnquiry`, `MarkEnquiryReplied`, `PublishTour`). No cryptic abbreviations.

### 10.2 Layers

```
src/
  domain/          entities, value objects, state machines, domain errors, policies (pure)
  application/     use cases (commands and queries), ports (interfaces), domain events
  infrastructure/  adapters: D1/Drizzle repositories, R2 media store, Turnstile verifier,
                   rate limiter, auth glue, in-memory fakes for tests
  interface/       Astro pages, actions, endpoints, middleware, DTO mappers (thin)
  ui/              React islands, components, hooks, motion, illustrations (no business rules)
  server/          container.ts (composition root), env.ts (typed, validated config)
```

An endpoint does exactly this: parse (Zod) → authenticate → authorise → call one use case → map the `Result` to a response DTO. No business logic in routes or components, and database rows or vendor types never cross the interface boundary.

### 10.3 Design patterns to use (and where)

| Pattern | Where | Why |
|---|---|---|
| Repository + unit of work (D1 `batch`) | `TourRepository`, `EnquiryRepository`, `BookingRepository` | Persistence behind ports. Atomic multi-writes |
| Use case / command handler | Every user action | One entry point where authorisation, validation of rules and auditing happen |
| Query handlers / read models (CQRS-lite) | Admin lists, dashboards, public listings | Reads shaped for screens, separate from write models |
| Strategy | `PaymentProvider`, `Notifier`, `MediaStore`, `FieldCipher`, motion tier | Swap behaviour by configuration |
| Adapter / anti-corruption layer | Turnstile, R2, Better Auth, rate limiter | Third-party APIs and types stay in `infrastructure` |
| State pattern (explicit transition tables) | Enquiry and booking lifecycles | Illegal transitions return errors. Exhaustively tested |
| Factory | Container, per-kind booking creation | Centralised, validated construction |
| Observer / typed domain events | `EnquiryReceived`, `BookingRequested`, `TourPublished` → notifier, audit log, cache purge | Decouples side effects from use cases. Non-critical handlers run via `ctx.waitUntil` |
| Decorator / middleware chain | Auth, rate limit, origin check, logging, caching | Compose cross-cutting concerns, never inline them |
| Policy object | `can(actor, action, resource)` | One pure, table-tested authorisation source |
| Null object | `NoopNotifier`, `ManualPaymentProvider` | Default behaviour without conditionals |
| UI: container/presentational, custom hooks, compound components | Islands | Logic in hooks (for example `useEnquiryWizard` as a reducer or state machine). Error boundaries around islands. `gsap.context` cleanup. A `useMotionTier` hook |

**Use a pattern only when it removes a real problem** (duplication, coupling, testability). No speculative abstractions: extract after the third similar use. Record non-obvious choices as ADRs.

### 10.4 Quality gates (all enforced in CI)
- **TypeScript:** `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`. No `any`. No `as` casts without a justification comment. `unknown` at boundaries.
- **ESLint:** typescript-eslint `strictTypeChecked` and `stylisticTypeChecked`, `jsx-a11y` (from the first React island on; ADR-0019), security rules (evaluate `eslint-plugin-security` for noise), a `complexity` cap (around 10), and `no-restricted-syntax` / `no-restricted-imports` banning `dangerouslySetInnerHTML`, `set:html`, string-built SQL, and layer violations. Prettier for formatting.
- **Architecture and hygiene:** dependency-cruiser for layers and cycles, `knip` for dead code and unused dependencies, `size-limit` for bundle budgets.
- **Tests:**
  - Domain and application: unit tests with enforced coverage thresholds (around 90% lines and branches).
  - **Contract tests** for every repository port, run against both the in-memory fake and the real D1 implementation (Miniflare).
  - **Property-based tests** (fast-check) for value objects, validators, `Money` and state machines.
  - Integration tests for endpoints using the in-memory container.
  - Playwright e2e for critical journeys (enquiry, booking request, admin sign-in and inbox), with screenshots and axe accessibility checks.
  - Periodic mutation testing (Stryker) on domain and application code.
- **Reviews:** small PRs. A PR template covers what and why, risk, the security checklist and screenshots. Before merging auth, authorisation, upload or CSP code, run a review pass with fresh context against the ASVS items.
- **Observability:** structured JSON logs with a correlation ID. TSDoc on ports and use cases. Keep functions small (around 40 lines or fewer).

## 11. Security by design

Security is built into every phase, not bolted on at the end. **Target OWASP ASVS 5.0 Level 2** for authentication, the admin area and personal data. ASVS 5.0.0 has 17 chapters and three cumulative levels, and Level 1 alone does not demonstrate compliance, which is why we aim for Level 2. Check the current ASVS version. Use ASVS chapters as the checklist, the current OWASP Top 10 as the awareness list, and the OWASP Cheat Sheets for implementation detail. Track every applicable requirement in `docs/ASVS_CHECKLIST.md` (met / not applicable / planned, plus evidence).

### 11.1 Process (secure SDLC)
1. **Threat model before code.** Write `docs/THREAT_MODEL.md` using STRIDE over each data flow (visitor → public pages → enquiry API → D1; admin → auth → admin API → D1/R2; CI/CD and the supply chain). Assets: owner and staff accounts; enquiry and booking personal data (names, contact details, and travel dates and party makeup, which reveal when people are away); uploaded media; secrets; the domain and brand reputation. Actors: anonymous visitors, bots, malicious visitors, a compromised staff account, a compromised dependency. Update it whenever the attack surface changes.
2. **Security requirements are acceptance criteria** on each task. The PR template carries a security checklist.
3. **Secure defaults:** least privilege, deny by default, fail closed.
4. **Automated gates that must pass to merge:** secret scanning (gitleaks, pre-commit and CI), static analysis (CodeQL for JS/TS and/or Semgrep), dependency vulnerability scanning (OSV-Scanner or `pnpm audit`), GitHub dependency review on PRs, a licence check, lockfile integrity (`pnpm install --frozen-lockfile`), lint security rules, typecheck and tests.
5. **Independent review before each phase release:** fresh-context review of auth, authorisation, uploads, CSP and data handling. Run an OWASP ZAP baseline scan against the preview deployment.
6. **Pre-launch hardening review** in Phase 6, with sign-off recorded in `docs/DECISIONS.md`.

### 11.2 Abuse cases to design and test against
Bot flooding of enquiries and bookings · user enumeration · credential stuffing and brute force on the admin · stored XSS through enquiry or booking fields shown in the admin, and through journal Markdown · IDOR on enquiries, bookings, media and confirmation pages · CSRF on admin actions · clickjacking · open redirects · upload abuse (polyglot files, SVG scripts, oversize, EXIF location leaks) · cache poisoning and cache deception (personal or authenticated responses cached at the edge) · SSRF (none intended: never fetch user-supplied URLs server-side) · quota-exhaustion DoS against free-tier limits · supply-chain compromise (malicious package, compromised GitHub Action, leaked token) · secrets leaked in the public repo · account takeover through recovery flows · dangling DNS or subdomain takeover · domain spoofing and booking-fraud phishing aimed at the agency's customers · leaks through logs, error pages and analytics · CSV or formula injection if export is added · race conditions (double submit, double booking, concurrent status changes).

### 11.3 Authentication and sessions (owner and staff)
- Better Auth only. Never write custom crypto or hand-rolled sessions. Use library defaults for password hashing. No password hints or security questions.
- **Passkey-first sign-in** (WebAuthn via the Better Auth passkey plugin): phishing-resistant and easy for a non-technical owner (fingerprint or face unlock). Fallback: password plus TOTP (the two-factor plugin, with backup codes). **MFA is mandatory for every admin account before production launch.**
- Passwords: minimum 12 characters, allow long passphrases (64+), no composition rules, and reject breached passwords with Better Auth's Have I Been Pwned plugin (it sends only a hash prefix). Verify current plugin APIs.
- **Recovery:** no email-based self-service reset, because it makes the inbox the weakest link. Recovery uses backup codes, or a developer-run script that requires out-of-band identity verification, documented in `docs/HANDOVER.md`.
- **Sessions:** `HttpOnly`, `Secure`, `SameSite=Lax` cookies (Strict where it does not break flows), with a `__Host-` prefix if the library supports it (verify). Rotate the session ID on sign-in and on privilege change. Use an idle timeout and an absolute lifetime (propose about 8 hours idle and 30 days absolute, tuned with the owner), server-side revocation, "sign out everywhere", and a session list on the Security page.
- **Step-up re-authentication** for sensitive actions: changing credentials or MFA, creating staff accounts, exporting or deleting personal data, and **changing the contact details or WhatsApp number shown on the site** (a classic fraud vector). Log these and notify the owner in the dashboard.
- **Login protection:** per-IP and per-account throttling with backoff (never permanent lockout, which enables denial of service), generic error messages, constant-time comparisons, identical timing for unknown users, no username enumeration on any endpoint, and Turnstile after repeated failures.
- Roles: `owner`, `staff`, `demo-readonly`. Only the owner manages settings and staff.

### 11.4 Authorisation
- Deny by default. One pure policy module, `can(actor, action, resource)`, enforced in the **use-case layer**. Hiding a button in the UI is cosmetic.
- **Route manifest.** Declare every route in one manifest (path, method, auth requirement, roles, rate-limit class, CSRF mode). Middleware reads it. A table-driven test fails CI if a route is missing from it or behaves inconsistently for anonymous, staff and owner callers.
- **IDOR:** authorise every object access by role and ownership, never by merely knowing an ID. Public booking-status pages use unguessable tokens (at least 128 bits from a CSPRNG), stored hashed and expiring. Short reference codes are for humans and never grant access to personal data.

### 11.5 Input, output and injection
- Parse every boundary with strict Zod schemas (`.strict()`, maximum lengths, NFC normalisation, trimming, enums instead of free text), cap request sizes, and reject unexpected content types.
- SQL only through the Drizzle query builder or parameterised `sql` templates. Lint-ban string-built SQL.
- Output: rely on Astro and React escaping. **Never** use `set:html` or `dangerouslySetInnerHTML`, except for Markdown rendered through a vetted allow-list sanitiser pipeline (for example rehype-sanitize; verify it runs in the Workers runtime). Enquiry and booking text is rendered as plain text in the admin, with no auto-linking.
- URLs: allow-list schemes (`https`, `mailto`, `tel`). Build `wa.me` and `mailto` links with `URL` and `URLSearchParams`. External links get `rel="noopener noreferrer"`. Redirect only to allow-listed relative paths.
- Logs: structured. Never let raw user input shape a log format string. Strip newlines.
- If CSV export is ever added, neutralise formula injection (cells starting with `=`, `+`, `-`, `@`, tab or carriage return) and require step-up authentication.

### 11.6 Browser-side protection
- **Send CSP as an HTTP response header.** Astro 6 has a built-in `security.csp` option, but it delivers a `<meta>` policy, which cannot send violation reports and cannot carry `frame-ancestors`. Use it for hashes if helpful, but set the full policy in a header: middleware for SSR pages (per-request nonce) and a `_headers` file for static assets (verify support). Tune with `Content-Security-Policy-Report-Only` first, then enforce.
  ```
  default-src 'self'; script-src 'self' 'nonce-…' 'strict-dynamic'; style-src 'self' 'nonce-…';
  img-src 'self' data: blob: <media-origin>; font-src 'self';
  connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com;
  object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
  ```
  Adjust to what actually loads, and avoid `unsafe-inline` and `unsafe-eval`. GSAP must not require `unsafe-eval`. If a dependency does, replace or isolate it.
- **Other headers:** `Strict-Transport-Security` (long max-age, `preload` only once stable), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` denying camera, microphone, geolocation, payment, USB and similar, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY` as a legacy backup, and `Cache-Control: no-store` on the admin and any response containing personal data. Do not add COEP unless needed, because it can break Turnstile.
- **CSRF:** `SameSite` cookies **plus** `Origin` and `Sec-Fetch-Site` validation on every state-changing request (enable Astro's origin check and verify it works). Mutations only via POST, PUT, PATCH or DELETE. No state changes on GET. No permissive CORS: same-origin only, never `*` with credentials.
- **Third-party code:** self-host fonts and libraries. No tag managers or ad scripts. Subresource Integrity for any unavoidable external script. No service worker unless justified (cache-poisoning risk). No secrets in the client bundle (only `PUBLIC_` variables). No sensitive data in `localStorage`.
- Target Mozilla Observatory grade A or better, asserted in e2e tests.

### 11.7 Abuse, bots and availability
- **Turnstile** on every public form, with **server-side token verification** (secret key, single use, check action and hostname). Add a honeypot field and a minimum-fill-time check as extra signals.
- **Layered rate limiting:** the Workers Rate Limiting binding (windows of 10 or 60 seconds) is a cheap, loose filter and is not meant for strict enforcement, so add strict counters in D1 or a SQLite-backed Durable Object for login, enquiries and bookings. Use Cloudflare WAF managed rules and bot protections where the plan allows (verify).
- **Quota circuit breaker:** track daily submissions and writes. When a threshold is reached, stop accepting new submissions gracefully (WhatsApp or mailto fallback) instead of letting D1 fail unpredictably. The admin dashboard shows a health banner.
- Payload caps, maximum page sizes, query timeouts, no unbounded loops or queries. **Idempotency keys** on submissions prevent double submits. Guarded status transitions with optimistic concurrency prevent double bookings and races.

### 11.8 Data protection and privacy
- **Minimise data:** collect only name, contact details, trip preferences, dates and party size. **Never collect or store payment card data. Do not collect passport, ID or health data** in v1. If a later requirement needs sensitive fields, stop and ask. They would need field-level encryption (AES-GCM through Web Crypto, key in a Wrangler secret, behind a `FieldCipher` strategy), access logging and a retention rule.
- **Retention:** a scheduled job (Cron Trigger) anonymises or deletes closed enquiries and expired booking requests after a configurable period (propose 12 months; the owner decides with proper advice). Provide an admin tool to delete or export one person's data on request.
- Privacy notice and consent text at the point of collection, plus a privacy policy page. Laws that may apply to visitors (for example EU and UK GDPR, and Sri Lanka's Personal Data Protection Act) are requirements to confirm with a qualified professional. **Never claim legal compliance anywhere on the site.**
- **Encryption:** TLS everywhere. Platform encryption at rest. R2 uses **separate buckets** for public media and private backups, never allows public listing, and keeps backups private.
- **Uploads (admin only):** size and dimension caps. Validate the real file type by magic bytes, not by extension or declared MIME type. **No SVG uploads** (script risk). Re-encode images (this strips EXIF and GPS data), use random keys, set `Content-Type` server-side, and send `nosniff`.
- **Logs and analytics:** no PII or secrets in logs. Hash or truncate IPs in audit data. Privacy-friendly analytics only.
- **Secrets:** Wrangler secrets only, separate per environment, validated at startup by a typed Zod `env.ts` that fails fast. Never in the repo, build output or client bundle. A rotation runbook lives in `docs/HANDOVER.md`. If a secret leaks, rotate it immediately, then clean history.
- **Backups and recovery:** D1 Time Travel plus scheduled encrypted exports. Test a restore before launch.

### 11.9 Supply chain and CI/CD
- Keep dependencies minimal. Before adding one, check maintainers, activity, size and install scripts, and verify the exact package name (typosquatting).
- pnpm with a committed lockfile and `--frozen-lockfile` in CI. Disallow dependency lifecycle scripts except an explicit allow-list. Consider a release-age delay for brand-new versions. Pin security-critical packages (auth, crypto, sanitiser) exactly.
- Dependabot or Renovate with grouped, reviewed updates. Never auto-merge major bumps.
- **GitHub Actions:** pin third-party actions to full commit SHAs. Default `permissions:` to read-only and elevate per job. Never use `pull_request_target` with untrusted code. Expose no secrets to fork PRs.
- **Cloudflare API token** scoped to the minimum (this account or zone, Workers/D1/R2 only), stored as a GitHub secret and rotated. Protect `main`: PRs required, required checks, linear history, no force-push. Require 2FA on GitHub.
- For the public portfolio repo, also: generate an SBOM (CycloneDX), run OpenSSF Scorecard, add `SECURITY.md` with private vulnerability reporting, and serve `/.well-known/security.txt`.

### 11.10 Security testing (automated, in CI)
- **Route manifest test** (§11.4) and an **authorisation matrix test**: every admin endpoint × {anonymous, staff, owner, demo} gives the expected result.
- **IDOR tests:** one user, or an anonymous caller, cannot read or modify another's objects.
- **Property tests** (fast-check) for validators and state machines, including hostile strings (very long, Unicode edge cases, null bytes, HTML, SQL metacharacters).
- **XSS corpus tests:** payloads in every free-text field render as inert text in admin and public views.
- Tests for rate limits, Turnstile failures, the quota breaker, double submits and concurrent transitions.
- Playwright **header tests** (CSP, HSTS, cache headers on the admin) and a **no-secrets-in-bundle** check.
- **Upload tests:** wrong type, polyglot, oversize, SVG and mismatched extension are all rejected.
- OWASP ZAP baseline scan against the preview deployment.

### 11.11 Audit, monitoring and incident response
- Append-only `audit_log` for auth events and every admin write (who, what, when, truncated or hashed IP, before/after summary). A **Security activity** page shows the owner recent sign-ins, devices and failures. Notify the owner in the dashboard on a new-device sign-in and on any change to contact details.
- Structured JSON logs with a correlation ID on every request. One central error handler returns generic messages with that ID and never leaks stack traces.
- **Kill switches** (config or KV flags checked at runtime): `enquiries_enabled`, `bookings_enabled`, `admin_lockdown`.
- `docs/INCIDENT_RESPONSE.md`: revoke sessions, rotate secrets, flip kill switches, restore from Time Travel, preserve logs, notify affected people where required, write a post-mortem.

### 11.12 People and account hygiene (document in `docs/HANDOVER.md` and tell the humans)
- Passkeys or MFA on GitHub, Cloudflare, the domain registrar and the owner's email. Recovery codes stored offline. Use a separate browser profile for admin work.
- **Domain:** registrar lock, DNSSEC where supported, CAA records, and **SPF, DKIM and DMARC with a reject policy** (a null SPF record if no email is sent) so the agency's domain cannot be spoofed.
- **Fraud notice for guests:** a visible "How we'll contact you and how payments work" page, because fake-booking phishing is the main real-world threat to travel agencies. Booking confirmations state how payment will be arranged and warn guests to ignore requests that arrive through other channels.

## 12. Engineering conventions

- TypeScript strict, no `any` without a comment. Conventional Commits. Small branches and PRs (`feat/…`, `fix/…`). Never force-push shared branches.
- Layout: `src/{domain,application,infrastructure,interface,ui,server}` as defined in §10.2 (with `src/server/container.ts` as the composition root), plus `drizzle/` (migrations), `docs/`, `scripts/`, and `tests/{unit,contract,integration,e2e,security}`.
- **`brand.config.ts`** is the single source for name, tagline, contact details, social links, WhatsApp number, legal text and brand-level tokens. A rebrand means editing this file and swapping assets under `public/brand/`.
- **`DEMO_MODE`** env flag controls the demo notice and unset-contact behaviour.
- Placeholder convention: `PLACEHOLDER` marker in code, `isPlaceholder: true` in data. A script (`scripts/list-placeholders`) lists every placeholder so handover is a checklist.
- Docs you maintain: `docs/DECISIONS.md` (short ADRs: decision, why, date, pinned versions), `docs/ROADMAP.md` (phases and how status is tracked; the live status is generated, never typed), `docs/DESIGN.md` (living style guide), `docs/THREAT_MODEL.md`, `docs/ASVS_CHECKLIST.md`, `docs/INCIDENT_RESPONSE.md`, `docs/HANDOVER.md` (fork, secrets and rotation, password-reset script, backups, account hygiene, upgrade path), `SECURITY.md` (how to report a vulnerability), `CREDITS.md` (every photo's photographer and URL, map data source, font licences).
- Environments: local (Miniflare), preview (per PR), production. Migrations are committed and reviewed before applying remotely. Keep a D1 export script.

## 13. Public demo and private fork

- The public repo contains no real data, brand or secrets. Brand and content come from `brand.config.ts` and seed files.
- The private fork pulls from upstream and overrides only config, assets, seeds and secrets. Design every config surface with that in mind.
- The owner should own the production Cloudflare account and domain.

## 14. How to work

1. Start every session by reading this file and `docs/DECISIONS.md`, then run `git status`.
2. Plan before large work. State assumptions. Build thin vertical slices. Deploy early.
3. Verify current docs before using any library API. Do not guess Cloudflare, Astro or Better Auth APIs.
4. Make routine decisions yourself and record them in `docs/DECISIONS.md`. Stop and ask only for the items in §2.9 or when a decision is expensive to undo.
5. Check visual work with Playwright screenshots at 360, 768 and 1440 px, and with throttled CPU and network.
6. **Definition of done** for any feature: typecheck, lint and tests pass · layer-boundary and dead-code checks pass · security gates green (secret scan, static analysis, dependency audit) · the route manifest and authorisation tests cover any new endpoint · inputs parsed with Zod and outputs encoded · threat model and ASVS checklist updated if the attack surface changed · works at 360 px · keyboard and screen-reader sanity checked · reduced-motion respected · performance budgets met · copy in voice · placeholders flagged · no console errors · docs updated.
7. Do not modify unrelated files, commit secrets, or add heavy dependencies without justification.
8. If a locked decision in §3 changes, update §3 and `docs/DECISIONS.md` in the same change.
9. Track work in GitHub issues, one per slice or task, in its phase milestone (`docs/ROADMAP.md`). If no issue fits, create one first. Open the PR as a draft early and put `Closes #n` in its description, so the Roadmap issue shows the work in progress and moves it to done on merge. Never edit the Roadmap issue by hand.

## 15. Open items (do not block on these)

Logo and final brand name (also check name and domain availability before launch) · real contact details · real tours and prices · any official registration or licence details · photos · domain · owner's Cloudflare account · payment gateway choice and its supported currencies and cards · legal pages.

**Reference sites:** supplied by Kronoz on 2026-11-29 and summarised in `docs/DESIGN.md` (Husqvarna Vitpilen 401, Prime Racing, Koenigsegg, Granbell Hotel Colombo, Red Dot Tours). Take principles from them, never their layouts, assets or branding.

## 16. First session checklist

1. Create the repo skeleton, the layered `src/` structure with enforced import rules, tooling, CI (including the §11 security gates), and the `docs/` files.
2. Write first drafts of `docs/THREAT_MODEL.md` and `docs/ASVS_CHECKLIST.md`, then the typed `env.ts`, the security-header middleware and the route manifest.
3. Ask the human to run `wrangler login` and create the Cloudflare project. Do not try to work around auth.
4. Write the three art-direction options in `docs/DESIGN.md` and ask Kronoz to pick one.
5. Build the first vertical slice end to end through all layers: hero → map → one tour → enquiry form (Turnstile, rate limit, Zod, use case, repository) saving to D1, with tests. Deploy it.
