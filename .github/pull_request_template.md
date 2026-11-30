## What and why

Closes #

<!-- The issue this PR finishes. Merging closes it and updates the Roadmap issue (docs/ROADMAP.md).
Open the PR as a draft early and the issue shows as in progress. -->

<!-- What changes, and the reason. -->

## Risk

<!-- What could break? How would we notice? How do we roll back? -->

## Security checklist (AGENTS.md §11)

- [ ] Every new input is parsed with a strict Zod schema (lengths capped, enums not free text)
- [ ] Output is encoded; no `set:html`, `dangerouslySetInnerHTML` or string-built SQL
- [ ] New routes are in `src/interface/routes/manifest.ts` with access, rate-limit, CSRF and cache settings
- [ ] Authorisation is checked in the use case, not only in the UI; object access checks ownership or role
- [ ] No personal data or secrets in logs, errors, analytics, the client bundle or the repo
- [ ] Responses with personal data or behind a session are `no-store`
- [ ] Threat model and ASVS checklist updated if the attack surface changed
- [ ] Auth, authorisation, upload or CSP changes: a fresh-context review against ASVS was done

## Quality checklist (AGENTS.md §14.6)

- [ ] `pnpm check` passes locally
- [ ] Works at 360 px; keyboard and screen-reader sanity checked; reduced motion respected
- [ ] Copy is in voice (admin copy plain); placeholders are flagged
- [ ] Docs updated (`docs/DECISIONS.md` for any non-obvious choice)

## Screenshots

<!-- 360, 768 and 1440 px for visual changes. -->
