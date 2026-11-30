# Handover

How the owner's private fork is set up, run and kept safe. Sections fill in as phases land; nothing
here is final until Phase 6.

## 1. Accounts the owner should own

Cloudflare (Workers, D1, R2), the domain registrar, GitHub (for the private fork), and the agency's
email. Turn on passkeys or MFA on every one and keep recovery codes offline (`AGENTS.md` §11.12).
Use a separate browser profile for admin work.

## 2. Local development (today)

1. Install Node.js 24 LTS (24.16 or newer) and enable pnpm: `corepack enable`.
2. `pnpm install`
3. Enable the secret-scanning pre-commit hook: `git config core.hooksPath .githooks`, then install
   gitleaks (Windows: `winget install gitleaks`).
4. `cp .dev.vars.example .dev.vars`, then set `IP_HASH_SECRET` to a random 64-character hex string.
   The example's Turnstile test secret and `ALLOW_TEST_TURNSTILE=true` only ever work locally.
5. `pnpm db:migrate:local` creates the local D1 database.
6. `pnpm dev` runs the site in Cloudflare's local runtime (workerd).
7. `pnpm check` runs every quality gate that CI runs, except the end-to-end tests (`pnpm test:e2e`).

## 3. Cloudflare setup (first deploy)

1. `pnpm exec wrangler login` (a human does this; tools never handle the credentials).
2. `pnpm exec wrangler d1 create hansika-travels`, then put the database ID it prints into
   `wrangler.jsonc` (replacing the all-zero placeholder), and apply the migrations:
   `pnpm exec wrangler d1 migrations apply DB --remote`.
3. **Turnstile.** In the Cloudflare dashboard, create a Turnstile widget (managed mode) for the site's
   hostnames. Then:
   - build with `PUBLIC_TURNSTILE_SITE_KEY` set to the widget's site key (it is public);
   - `pnpm exec wrangler secret put TURNSTILE_SECRET_KEY` with the widget's secret key;
   - set `TURNSTILE_HOSTNAMES` in `wrangler.jsonc` to the same hostnames, comma-separated.
     A test secret, or a real secret without hostnames, switches enquiries off (the form offers email
     and the log says which key is wrong) rather than leaving the form unprotected.
4. `pnpm exec wrangler secret put IP_HASH_SECRET` with a new random 64-character hex string. Use a
   different value from local development.
5. `pnpm deploy` builds and deploys.
6. Send one test enquiry on the live site. Then open Workers Logs for one request and check that no
   raw IP address or request header appears; if the platform's invocation logs include them, decide
   whether to keep invocation logs on (they expire after a few days).
7. For CI deploys: create an API token limited to this account with Workers, D1 and R2 edit rights,
   and store it as the `CLOUDFLARE_API_TOKEN` GitHub secret.

## 4. Making the fork the owner's own

- Edit `brand.config.ts` (name, tagline, site URL, contact details, WhatsApp number, legal details,
  palette) and replace the files under `public/brand/`.
- Edit `places.config.ts`: the places the owner wants on the map, one line each (a town on the road
  sketch in `src/ui/map/roads.ts`). `pnpm test` checks the list.
- Set `DEMO_MODE` to `"false"` in `wrangler.jsonc`. **The public demo keeps no enquiries
  (ADR-0024)**, so a fork left in demo mode would drop real ones. After deploying, send a test
  enquiry: its ticket must say "Got it! We'll message you within a day", not "Demo ticket", and the
  enquiry must be in D1.
- Run `pnpm placeholders` and clear every item it lists.
- Pull upstream changes regularly; the fork should only differ in config, assets, seeds and secrets.

## 5. Secrets and rotation

Secrets live only in Wrangler (`wrangler secret put`) and, for CI, GitHub secrets. Never in the repo,
the build output or the browser bundle. To rotate: put the new value, deploy, then revoke the old one at
its source. See `docs/INCIDENT_RESPONSE.md` for emergencies.

## 6. To be written

Password-reset and session-revoke scripts (Phase 2), backups and restore test (Phase 6), upgrade path to
Workers Paid, payment gateway integration, DNS and email authentication (SPF, DKIM, DMARC).
