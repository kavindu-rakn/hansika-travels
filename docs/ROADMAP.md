# Roadmap

**Live status: [the Roadmap issue](https://github.com/kavindu-rakn/hansika-travels/issues/6)**
(pinned at the top of Issues) · [Milestones](https://github.com/kavindu-rakn/hansika-travels/milestones)

This file explains the plan and how status is tracked. It holds no status itself, so it cannot go
out of date. The Roadmap issue is rebuilt from GitHub milestones, issues and pull requests by
`.github/workflows/roadmap.yml` (ADR-0023).

## Phases

Each phase from `AGENTS.md` §6 is a milestone. Each slice or task is an issue in it, with a short
description and "Done when" notes.

| Phase                  | What it delivers                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| 0 · Foundation         | Repo, tooling, CI and security gates, docs, brand config and design tokens                         |
| 1 · Live demo          | Public site v0.1: home, tours, services, story, contact, trip enquiry, SEO. Deployed and kept live |
| 2 · Admin dashboard    | Sign-in, enquiries inbox, tours and services editors, settings, bookings list                      |
| 3 · Booking frontend   | Request-to-book flows for every bookable kind, confirmation with a reference code, manual payment  |
| 4 · Journal and guides | Markdown journal posts and guides                                                                  |
| 5 · Polish             | Page transitions, performance on slow devices, accessibility audit, public demo admin              |
| 6 · Handover and fork  | Private fork, real brand and content, owner's accounts and domain, backups, payments, legal pages  |

## How status is worked out

Nobody types a status. The script reads it from things that change as the work happens:

| Status           | Comes from                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Done**         | The issue is closed as completed (a merged PR that says `Closes #n` does this)                                         |
| **In progress**  | The issue is open and an open PR from this repo, drafts included, says it closes it, or it has the `in progress` label |
| **Needs Kronoz** | The issue has the `needs Kronoz` label: a step only Kronoz can do (a login, a download OK, a decision)                 |
| **Next**         | Anything else still open in the current phase                                                                          |

The current phase is the first milestone that is neither closed nor fully done. Issues closed as
"not planned" or "duplicate" drop out of the counts. Issues with no milestone are counted and
linked, but not listed by title.

The workflow runs on every issue, milestone and pull request change, on every push to `main`, once a
day, and on demand from the Actions tab. It only edits the issue when something actually changed.

## Keeping it current

Three habits, all part of normal work:

1. **Every PR says `Closes #n`** for the issue it finishes. The PR template has the line. Merging
   closes the issue and it moves to Done.
2. **Open the PR as a draft early.** The issue shows as In progress as soon as the draft exists. If
   work starts without a PR, add the `in progress` label.
3. **New work gets an issue in a milestone.** If something only Kronoz can do blocks it, add
   `needs Kronoz`, and remove the label once that step is done (or close the issue if that step was
   the whole task).

To check the output without saving it:

```sh
GITHUB_REPOSITORY=kavindu-rakn/hansika-travels GITHUB_TOKEN=$(gh auth token) node scripts/roadmap.ts --dry-run
```

## In the private fork

The workflow and script work unchanged: `GITHUB_REPOSITORY` is set by Actions. The fork needs the
three labels (`roadmap`, `in progress`, `needs Kronoz`, or renamed in `scripts/roadmap.ts`), its
own milestones and issues, and one open issue labelled `roadmap` for the script to rewrite.
