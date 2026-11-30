/**
 * Rewrites the pinned Roadmap issue from milestones, issues and pull requests (docs/ROADMAP.md).
 *
 *   node scripts/roadmap.ts             update the issue (the Roadmap workflow runs this)
 *   node scripts/roadmap.ts --dry-run   print the Markdown instead
 *
 * Needs GITHUB_TOKEN (issues: write, pull-requests: read) and GITHUB_REPOSITORY ("owner/name"),
 * which GitHub Actions sets. Locally:
 *   GITHUB_REPOSITORY=kavindu-rakn/hansika-travels GITHUB_TOKEN=$(gh auth token) node scripts/roadmap.ts --dry-run
 *
 * Status is never typed by hand: closed means done, an open same-repo PR that closes the issue
 * (or the "in progress" label) means in progress, the "needs Kronoz" label means waiting on him,
 * and everything else open is next. Runs on plain Node (type stripping), so it imports nothing
 * from src/.
 */
import { z } from 'zod';

const ROADMAP_LABEL = 'roadmap';
const IN_PROGRESS_LABEL = 'in progress';
const NEEDS_YOU_LABEL = 'needs Kronoz';
const STAMP_PREFIX = '<sub>Updated ';
const BAR_WIDTH = 10;
const FULL = String.fromCodePoint(0x2588);
const EMPTY = String.fromCodePoint(0x2591);
const DROPPED_REASONS = new Set(['NOT_PLANNED', 'DUPLICATE']);

const PageInfo = z.object({ hasNextPage: z.boolean() });
const PullRequest = z.object({
  number: z.number(),
  isDraft: z.boolean(),
  isCrossRepository: z.boolean(),
});
const Issue = z.object({
  number: z.number(),
  title: z.string(),
  state: z.enum(['OPEN', 'CLOSED']),
  stateReason: z.string().nullable(),
  labels: z.object({ nodes: z.array(z.object({ name: z.string() })) }),
  closedByPullRequestsReferences: z.object({ nodes: z.array(PullRequest) }),
});
const IssueList = z.object({ pageInfo: PageInfo, nodes: z.array(Issue) });
const Milestone = z.object({
  title: z.string(),
  url: z.string(),
  state: z.enum(['OPEN', 'CLOSED']),
  issues: IssueList,
});
const RoadmapData = z.object({
  repository: z.object({
    url: z.string(),
    milestones: z.object({ pageInfo: PageInfo, nodes: z.array(Milestone) }),
    unplanned: IssueList,
    dashboard: z.object({
      nodes: z.array(z.object({ id: z.string(), number: z.number(), body: z.string() })),
    }),
  }),
});
const GraphQLResponse = z.object({
  data: z.unknown().optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});
const Env = z.object({
  GITHUB_TOKEN: z.string().min(1, 'GITHUB_TOKEN is not set'),
  GITHUB_REPOSITORY: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'GITHUB_REPOSITORY must be owner/name'),
});

type Issue = z.infer<typeof Issue>;
type Repository = z.infer<typeof RoadmapData>['repository'];
type Status = 'done' | 'dropped' | 'needsYou' | 'inProgress' | 'next';

interface Tracked {
  readonly issue: Issue;
  readonly status: Status;
  readonly phase: string;
}

interface Phase {
  readonly title: string;
  readonly url: string;
  readonly closed: boolean;
  readonly items: readonly Tracked[];
}

const ISSUE_FIELDS = `
  pageInfo { hasNextPage }
  nodes {
    number title state stateReason
    labels(first: 20) { nodes { name } }
    closedByPullRequestsReferences(first: 5, includeClosedPrs: false) {
      nodes { number isDraft isCrossRepository }
    }
  }`;

const QUERY = `query Roadmap($owner: String!, $name: String!, $roadmapLabel: String!) {
  repository(owner: $owner, name: $name) {
    url
    milestones(first: 20, states: [OPEN, CLOSED]) {
      pageInfo { hasNextPage }
      nodes {
        title url state
        issues(first: 100, states: [OPEN, CLOSED], orderBy: { field: CREATED_AT, direction: ASC }) {${ISSUE_FIELDS}}
      }
    }
    unplanned: issues(first: 100, states: [OPEN], filterBy: { milestoneNumber: "none" }) {${ISSUE_FIELDS}}
    dashboard: issues(first: 2, states: [OPEN], labels: [$roadmapLabel]) { nodes { id number body } }
  }
}`;

const UPDATE = `mutation UpdateRoadmap($id: ID!, $body: String!) {
  updateIssue(input: { id: $id, body: $body }) { issue { number } }
}`;

async function graphql(token: string, query: string, variables: object): Promise<unknown> {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'roadmap-script',
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error(`GitHub API returned HTTP ${String(response.status)}.`);
  const payload = GraphQLResponse.parse(await response.json());
  if (payload.errors?.length) throw new Error(payload.errors.map((e) => e.message).join('; '));
  return payload.data;
}

function labelsOf(issue: Issue): Set<string> {
  return new Set(issue.labels.nodes.map((label) => label.name));
}

/** Same-repo pull requests only: anyone can open a fork PR that says "Closes #n". */
function openPullRequests(issue: Issue): z.infer<typeof PullRequest>[] {
  return issue.closedByPullRequestsReferences.nodes.filter((pr) => !pr.isCrossRepository);
}

function statusOf(issue: Issue): Status {
  if (issue.state === 'CLOSED') {
    return DROPPED_REASONS.has(issue.stateReason ?? '') ? 'dropped' : 'done';
  }
  const labels = labelsOf(issue);
  if (labels.has(NEEDS_YOU_LABEL)) return 'needsYou';
  if (labels.has(IN_PROGRESS_LABEL) || openPullRequests(issue).length > 0) return 'inProgress';
  return 'next';
}

function shortName(title: string): string {
  return title.split(' · ')[0] ?? title;
}

function toPhases(repository: Repository): Phase[] {
  return repository.milestones.nodes
    .toSorted((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }))
    .map((milestone) => ({
      title: milestone.title,
      url: milestone.url,
      closed: milestone.state === 'CLOSED',
      items: milestone.issues.nodes
        .filter((issue) => !labelsOf(issue).has(ROADMAP_LABEL))
        .map((issue) => ({ issue, status: statusOf(issue), phase: shortName(milestone.title) })),
    }));
}

function progress(phase: Phase): { done: number; total: number } {
  const counted = phase.items.filter((item) => item.status !== 'dropped');
  return { done: counted.filter((item) => item.status === 'done').length, total: counted.length };
}

function isFinished(phase: Phase): boolean {
  const { done, total } = progress(phase);
  return phase.closed || (total > 0 && done === total);
}

/** Titles come from collaborators, but keep them inert: no HTML and no @-mention notifications. */
function escapeTitle(title: string): string {
  return title.replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('@', '&#64;');
}

function bar(done: number, total: number): string {
  const filled = total === 0 ? 0 : Math.round((done / total) * BAR_WIDTH);
  return `\`${FULL.repeat(filled)}${EMPTY.repeat(BAR_WIDTH - filled)}\``;
}

function pullRequestNote(issue: Issue): string {
  return openPullRequests(issue)
    .map((pr) => ` · ${pr.isDraft ? 'draft PR' : 'PR'} #${String(pr.number)}`)
    .join('');
}

function line(item: Tracked, withPhase: boolean): string {
  const phase = withPhase ? ` · ${item.phase}` : '';
  return `- #${String(item.issue.number)} ${escapeTitle(item.issue.title)}${phase}${pullRequestNote(item.issue)}`;
}

function section(
  heading: string,
  items: readonly Tracked[],
  withPhase: boolean,
  empty: string,
): string[] {
  return [
    '',
    `### ${heading}`,
    '',
    ...(items.length > 0 ? items.map((item) => line(item, withPhase)) : [empty]),
  ];
}

function table(phases: readonly Phase[], current: Phase | undefined): string[] {
  const rows = phases.map((phase) => {
    const { done, total } = progress(phase);
    const link = `[${phase.title}](${phase.url})`;
    const name = phase === current ? `**${link}** (now)` : link;
    const count = total === 0 ? 'not broken down yet' : `${String(done)} of ${String(total)}`;
    return `| ${name} | ${bar(done, total)} | ${count} |`;
  });
  return ['| Phase | Progress | Done |', '| --- | --- | --- |', ...rows];
}

function headline(current: Phase | undefined): string {
  if (current === undefined) return '**Every phase is done.**';
  const { done, total } = progress(current);
  return `**Now: [${current.title}](${current.url})**, ${String(done)} of ${String(total)} done.`;
}

function unplannedNote(repository: Repository): string[] {
  const count = repository.unplanned.nodes.filter(
    (issue) => !labelsOf(issue).has(ROADMAP_LABEL),
  ).length;
  if (count === 0) return [];
  const more = repository.unplanned.pageInfo.hasNextPage ? '+' : '';
  const search = `${repository.url}/issues?q=${encodeURIComponent('is:issue is:open no:milestone -label:roadmap')}`;
  return ['', `${String(count)}${more} open issue(s) have no phase yet: [see them](${search}).`];
}

/** Waiting and in-progress work from every phase; next and done from the current phase only. */
function lists(phases: readonly Phase[], current: Phase | undefined): string[] {
  const all = phases.flatMap((phase) => phase.items);
  const ofCurrent = current?.items ?? [];
  const where = current === undefined ? '' : ` in ${shortName(current.title)}`;
  const having = (items: readonly Tracked[], status: Status): Tracked[] =>
    items.filter((item) => item.status === status);
  return [
    ...section('Needs Kronoz', having(all, 'needsYou'), true, 'Nothing is waiting on Kronoz.'),
    ...section('In progress', having(all, 'inProgress'), true, 'Nothing is in progress.'),
    ...section(`Next${where}`, having(ofCurrent, 'next'), false, 'Nothing else is planned.'),
    ...section(`Done${where}`, having(ofCurrent, 'done'), false, 'Nothing yet.'),
  ];
}

function render(repository: Repository, now: Date): string {
  const phases = toPhases(repository);
  const current = phases.find((phase) => !isFinished(phase));
  return [
    '<!-- Built by .github/workflows/roadmap.yml from milestones, issues and pull requests. Edits here are overwritten; docs/ROADMAP.md explains the rules. -->',
    '',
    headline(current),
    '',
    ...table(phases, current),
    ...lists(phases, current),
    ...unplannedNote(repository),
    '',
    `${STAMP_PREFIX}${now.toISOString().slice(0, 16).replace('T', ' ')} UTC.</sub>`,
    '',
  ].join('\n');
}

function withoutStamp(body: string): string {
  return body
    .replaceAll('\r\n', '\n')
    .split('\n')
    .filter((text) => !text.startsWith(STAMP_PREFIX))
    .join('\n')
    .trim();
}

function assertComplete(repository: Repository): void {
  const truncated =
    repository.milestones.pageInfo.hasNextPage ||
    repository.milestones.nodes.some((milestone) => milestone.issues.pageInfo.hasNextPage);
  // Fail loudly rather than show wrong numbers.
  if (truncated)
    throw new Error('More than 20 milestones or 100 issues in one: raise the limits in QUERY.');
}

async function main(): Promise<void> {
  const env = Env.parse(process.env);
  const [owner = '', name = ''] = env.GITHUB_REPOSITORY.split('/');
  const variables = { owner, name, roadmapLabel: ROADMAP_LABEL };
  const { repository } = RoadmapData.parse(await graphql(env.GITHUB_TOKEN, QUERY, variables));
  assertComplete(repository);
  const body = render(repository, new Date());
  if (process.argv.includes('--dry-run')) {
    console.log(body);
    return;
  }
  const [dashboard, extra] = repository.dashboard.nodes;
  if (dashboard === undefined || extra !== undefined) {
    throw new Error(`Expected exactly one open issue labelled "${ROADMAP_LABEL}".`);
  }
  if (withoutStamp(body) === withoutStamp(dashboard.body)) {
    console.log(`Roadmap #${String(dashboard.number)} is already current.`);
    return;
  }
  await graphql(env.GITHUB_TOKEN, UPDATE, { id: dashboard.id, body });
  console.log(`Updated roadmap #${String(dashboard.number)}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
