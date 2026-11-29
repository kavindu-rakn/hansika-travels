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
4. `pnpm dev` runs the site in Cloudflare's local runtime (workerd).
5. `pnpm check` runs every quality gate that CI runs, except the end-to-end tests (`pnpm test:e2e`).

## 3. Cloudflare setup (first deploy)

1. `pnpm exec wrangler login` (a human does this; tools never handle the credentials).
2. Create resources when the first slice needs them: `wrangler d1 create hansika-travels`, then add the
   binding to `wrangler.jsonc`.
3. `pnpm deploy` builds and deploys.
4. For CI deploys: create an API token limited to this account with Workers, D1 and R2 edit rights,
   and store it as the `CLOUDFLARE_API_TOKEN` GitHub secret.

## 4. Making the fork the owner's own

- Edit `brand.config.ts` (name, tagline, site URL, contact details, WhatsApp number, legal details,
  palette) and replace the files under `public/brand/`.
- Set `DEMO_MODE` to `"false"` in `wrangler.jsonc`.
- Run `pnpm placeholders` and clear every item it lists.
- Pull upstream changes regularly; the fork should only differ in config, assets, seeds and secrets.

## 5. Secrets and rotation

Secrets live only in Wrangler (`wrangler secret put`) and, for CI, GitHub secrets. Never in the repo,
the build output or the browser bundle. To rotate: put the new value, deploy, then revoke the old one at
its source. See `docs/INCIDENT_RESPONSE.md` for emergencies.

## 6. To be written

Password-reset and session-revoke scripts (Phase 2), backups and restore test (Phase 6), upgrade path to
Workers Paid, payment gateway integration, DNS and email authentication (SPF, DKIM, DMARC).
