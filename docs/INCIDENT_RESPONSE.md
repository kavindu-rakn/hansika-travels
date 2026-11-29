# Incident response

**Status:** draft. Some steps refer to features that arrive in later phases (marked). Keep this short
enough to follow under stress.

## 1. Recognise

Signs: unexpected admin activity on the Security page (Phase 2), a guest reporting a strange payment
request, a secret-scan alert, a spike in errors or quota use in the Cloudflare dashboard, a Dependabot
or OSV alert for a dependency we use.

## 2. Contain (first 30 minutes)

1. **Flip kill switches** (Phase 1+): `enquiries_enabled`, `bookings_enabled`, `admin_lockdown`.
2. **Revoke sessions** (Phase 2): "Sign out everywhere" for the affected account, or the revoke
   script for all accounts.
3. **Rotate secrets** that might be exposed: `wrangler secret put <NAME>` for each, then redeploy.
   Rotate the Cloudflare API token in the dashboard and update the GitHub secret.
4. **Leaked secret in git:** rotate first, then remove it from history. Rotation is what actually
   protects you; history cleaning only limits further exposure.
5. **Malicious dependency:** pin to the last known-good version, delete `node_modules`, reinstall
   with `--frozen-lockfile`, redeploy, and check the build output for unexpected changes.

## 3. Preserve evidence

Export Workers Logs for the time window. Note correlation IDs from affected responses. Export the
`audit_log` (Phase 2). Do not delete anything that might be needed later.

## 4. Recover

- Data: restore D1 with Time Travel to a point before the incident (test this before launch).
- Code: redeploy a known-good commit (`wrangler rollback` or deploy the tag).
- Content: re-check the contact details and WhatsApp number shown on the site.

## 5. Notify

- Tell the owner in plain language: what happened, what is fixed, what they should do.
- If personal data may have been exposed, get qualified advice on legal notification duties
  (for example GDPR, UK GDPR, Sri Lanka PDPA) before telling affected people.
- If guests may be targeted by impersonation, update the "How we'll contact you and how payments work"
  page and message affected guests through a known-good channel.

## 6. Learn

Within a week, write a blameless post-mortem in `docs/incidents/YYYY-MM-DD-<slug>.md`: timeline,
cause, what helped, what didn't, follow-up actions. Update `docs/THREAT_MODEL.md` if the attack surface
or assumptions changed.
