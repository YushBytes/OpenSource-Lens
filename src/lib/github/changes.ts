import * as v from 'valibot';
import { LensError } from '../errors';
import { Name } from '../page';
import type { Fetched, GitHubClient } from './client';
import { Issue, IssueResults, PullRequest, Releases } from './schemas';

/** Something to look at again later. */
export const WatchTarget = v.object({
  kind: v.picklist(['repository', 'issue', 'pull']),
  /** `owner/name` */
  name: v.pipe(
    v.string(),
    v.check((name) => {
      const [owner, repo, more] = name.split('/');
      return v.is(Name, owner) && v.is(Name, repo) && more === undefined;
    }),
  ),
  /** Null for a repository. */
  number: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1))),
  title: v.pipe(v.string(), v.maxLength(500)),
});
export type WatchTarget = v.InferOutput<typeof WatchTarget>;

/** GitHub ignores the case of names. */
export const keyOf = ({
  kind,
  name,
  number,
}: Pick<WatchTarget, 'kind' | 'name' | 'number'>) =>
  `${kind}:${name.toLowerCase()}${number ? `#${String(number)}` : ''}`;
export const addressOf = ({ kind, name, number }: WatchTarget) =>
  `https://github.com/${name}${number ? `/${kind === 'pull' ? 'pull' : 'issues'}/${String(number)}` : ''}`;

/** What was true at the last look. A change is the difference to it. */
export const Snapshot = v.variant('kind', [
  v.object({
    kind: v.literal('issue'),
    state: v.string(),
    assignees: v.array(v.string()),
    comments: v.number(),
  }),
  v.object({
    kind: v.literal('pull'),
    state: v.string(),
    sha: v.string(),
    comments: v.number(),
  }),
  v.object({
    kind: v.literal('repository'),
    /** Addresses of releases already seen. */
    releases: v.array(v.string()),
    /** Issues for newcomers that were opened since then are looked for. */
    issuesFrom: v.number(),
    issues: v.array(v.number()),
  }),
]);
export type Snapshot = v.InferOutput<typeof Snapshot>;

export interface Change {
  /** Names the event on GitHub, so that the same one is never reported twice. */
  source: string;
  text: string;
  url: string;
  /** When it happened, if GitHub says so. */
  at: string | null;
}
export interface Look {
  snapshot: Snapshot;
  changes: Change[];
}

/** An old copy says nothing about now. */
function current<T>({ data, stale }: Fetched<T>): T {
  if (stale) throw new LensError(stale.code, stale.retryAt);
  return data;
}

const RELEASES = 10;
/** GitHub's search can take a while to know a new issue. */
const SEARCH_DELAY_MS = 30 * 60_000;
const MAX_SEEN = 100;
export const REPOSITORIES_PER_SEARCH = 24;

/** Compares one thing with the last look. The first look only remembers. */
export async function look(
  client: GitHubClient,
  target: WatchTarget,
  before: Snapshot | null,
  { signal, since, now }: { signal: AbortSignal; since: number; now: number },
): Promise<Look> {
  const base = `repos/${target.name}`;
  const options = { signal, force: true };
  if (target.kind === 'issue') {
    const issue = current(
      await client.get(
        `${base}/issues/${String(target.number)}`,
        Issue,
        options,
      ),
    );
    const snapshot = {
      kind: 'issue' as const,
      state: issue.state,
      assignees: issue.assignees.map((a) => a.login).sort(),
      comments: issue.comments,
    };
    if (before?.kind !== 'issue') return { snapshot, changes: [] };
    const joined = snapshot.assignees.filter(
      (a) => !before.assignees.includes(a),
    );
    const changes: (Change | null)[] = [
      snapshot.state === before.state
        ? null
        : issue.state === 'closed'
          ? {
              source: `closed ${issue.closed_at ?? issue.updated_at}`,
              text:
                issue.state_reason === 'not_planned'
                  ? 'Closed as not planned'
                  : 'Closed',
              url: issue.html_url,
              at: issue.closed_at,
            }
          : {
              source: `opened ${issue.updated_at}`,
              text: 'Opened again',
              url: issue.html_url,
              at: null,
            },
      joined.length > 0
        ? {
            source: `assigned ${snapshot.assignees.join(' ')} ${issue.updated_at}`,
            text: `Assigned to ${joined.join(', ')}`,
            url: issue.html_url,
            at: null,
          }
        : null,
      comments(before.comments, snapshot.comments, issue.html_url),
    ];
    return { snapshot, changes: changes.filter((c) => c !== null) };
  }

  if (target.kind === 'pull') {
    const pull = current(
      await client.get(
        `${base}/pulls/${String(target.number)}`,
        PullRequest,
        options,
      ),
    );
    const snapshot = {
      kind: 'pull' as const,
      state: pull.merged_at
        ? 'merged'
        : pull.state === 'open' && pull.draft
          ? 'draft'
          : pull.state,
      sha: pull.head.sha,
      comments: pull.comments + pull.review_comments,
    };
    if (before?.kind !== 'pull') return { snapshot, changes: [] };
    const changes: (Change | null)[] = [
      snapshot.state === before.state
        ? null
        : {
            source: `${snapshot.state} ${pull.merged_at ?? pull.closed_at ?? pull.updated_at}`,
            text:
              snapshot.state === 'merged'
                ? 'Merged'
                : snapshot.state === 'closed'
                  ? 'Closed without merging'
                  : snapshot.state === 'draft'
                    ? 'Now a draft'
                    : before.state === 'draft'
                      ? 'Ready for review'
                      : 'Opened again',
            url: pull.html_url,
            at: pull.merged_at ?? pull.closed_at,
          },
      snapshot.sha === before.sha
        ? null
        : {
            source: `commit ${snapshot.sha}`,
            text: 'New commits',
            url: `${pull.html_url}/commits`,
            at: null,
          },
      comments(before.comments, snapshot.comments, pull.html_url),
    ];
    return { snapshot, changes: changes.filter((c) => c !== null) };
  }

  const releases = current(
    await client.get(
      `${base}/releases?per_page=${String(RELEASES)}`,
      Releases,
      options,
    ),
  ).filter((r) => r.published_at !== null);
  const known = before?.kind === 'repository' ? before : null;
  const urls = releases.map((r) => r.html_url);
  return {
    snapshot: {
      kind: 'repository',
      releases: [...new Set([...urls, ...(known?.releases ?? [])])].slice(
        0,
        3 * RELEASES,
      ),
      issuesFrom: known?.issuesFrom ?? now,
      issues: known?.issues ?? [],
    },
    changes: !known
      ? []
      : releases
          // An old release can come into view when a newer one is deleted.
          .filter(
            (r) =>
              !known.releases.includes(r.html_url) &&
              Date.parse(r.published_at ?? '') >= since,
          )
          .map((r) => ({
            source: `release ${r.html_url}`,
            text: `${r.prerelease ? 'Pre-release' : 'Release'} ${r.name?.trim() || r.tag_name}`,
            url: r.html_url,
            at: r.published_at,
          })),
  };
}

function comments(before: number, now: number, url: string): Change | null {
  const added = now - before;
  return added > 0
    ? {
        source: `comments ${String(now)}`,
        text: added === 1 ? '1 new comment' : `${String(added)} new comments`,
        url,
        at: null,
      }
    : null;
}

type RepositorySnapshot = Extract<Snapshot, { kind: 'repository' }>;

/** New issues for newcomers in up to 24 repositories, with one search. */
export async function lookForIssues(
  client: GitHubClient,
  repositories: { name: string; snapshot: RepositorySnapshot }[],
  { signal, now }: { signal: AbortSignal; now: number },
): Promise<Map<string, Look>> {
  const from = Math.min(...repositories.map((r) => r.snapshot.issuesFrom));
  const q = [
    'is:issue is:open is:public archived:false',
    ...repositories.map((r) => `repo:${r.name}`),
    'label:"good first issue","help wanted"',
    `created:>=${new Date(from).toISOString().slice(0, 19)}Z`,
  ].join(' ');
  const { items } = current(
    await client.get(
      `search/issues?${new URLSearchParams({ q, sort: 'created', per_page: '50' }).toString()}`,
      IssueResults,
      { signal, force: true },
    ),
  );
  return new Map(
    repositories.map(({ name, snapshot }) => {
      const start = `https://github.com/${name}/issues/`.toLowerCase();
      const found = items.filter(
        (i) =>
          i.html_url.toLowerCase().startsWith(start) &&
          Date.parse(i.created_at) >= snapshot.issuesFrom &&
          !snapshot.issues.includes(i.id),
      );
      return [
        name,
        {
          snapshot: {
            ...snapshot,
            // Looks back a little the next time, and remembers what it has seen.
            issuesFrom: Math.max(snapshot.issuesFrom, now - SEARCH_DELAY_MS),
            issues: [...found.map((i) => i.id), ...snapshot.issues].slice(
              0,
              MAX_SEEN,
            ),
          },
          changes: found.map((i) => ({
            source: `issue ${String(i.id)}`,
            text: `New issue for newcomers: ${i.title}`,
            url: i.html_url,
            at: i.created_at,
          })),
        },
      ];
    }),
  );
}
