import type * as v from 'valibot';
import { LensError } from '../errors';
import {
  introduction,
  outline,
  readMarkdown,
  requirements,
  type Quote,
  type Requirement,
} from '../markdown';
import type { Fetched, GitHubClient } from './client';
import { loadPage, type LoadedPage, type RepositoryData } from './load';
import {
  ClosedPullRequests,
  File,
  Folder,
  IssueResults,
  Participation,
  Releases,
  type IssueSummary,
} from './schemas';

/** `none`: GitHub answered that it does not exist. `unavailable`: GitHub did not answer. */
export type Part<T> = T | 'none' | 'unavailable';

export interface Document {
  path: string;
  url: string;
  /** Too large for GitHub to send, so only the link can be shown. */
  unread: boolean;
}
export interface PullRequestHistory {
  /** The most recently updated closed pull requests that were looked at. */
  closed: number;
  merged: number;
  /** Written by people GitHub does not list as owner, member or collaborator. Bots excluded. */
  outside: { closed: number; merged: number };
  /** Half of the merged ones were merged within this many hours. */
  medianHours: number | null;
  since: string | null;
}
export interface Research extends Omit<LoadedPage, 'data'> {
  page: RepositoryData;
  /** The name that was asked for, when GitHub now uses another one. */
  renamedFrom: string | null;
  readme: Part<Document & { introduction: Quote[]; outline: Quote[] }>;
  contributing: Part<Document & { requirements: Requirement[] }>;
  releases: Part<v.InferOutput<typeof Releases>>;
  weeks: Part<number[]>;
  pulls: Part<PullRequestHistory>;
  /** Names in the `.github` folder, which show automated checks and issue forms. */
  setup: Part<v.InferOutput<typeof Folder>>;
  starters: Part<{ total: number; issues: IssueSummary[] }>;
}

export const RELEASES = 5;
const PULLS = 30;
const STARTERS = 5;
/** History changes slowly, and each of these costs a request. */
const SLOW_MS = 60 * 60_000;

/** The labels GitHub itself uses to find issues for newcomers. */
export const STARTER_LABELS = 'label:"good first issue","help wanted"';

export async function research(
  client: GitHubClient,
  name: string,
  options: { signal: AbortSignal; force: boolean },
): Promise<Research> {
  const [owner = '', repo = ''] = name.split('/');
  // Alone first: a wrong name then costs a few requests, not all of them.
  const main = await loadPage(
    client,
    { kind: 'repository', owner, repo },
    options,
  );
  if (main.data.kind !== 'repository') throw new LensError('internal');
  const page = main.data;
  // After a rename GitHub answers under the new name, so everything else asks for that one.
  const current = page.repository.full_name;
  const base = `repos/${current}`;
  const slow = { ...options, freshMs: SLOW_MS };
  const guide = locate(page.community?.contributing?.html_url);

  const [readme, contributing, releases, weeks, pulls, setup, starters] =
    await Promise.all([
      part(client.get(`${base}/readme`, File, slow)),
      page.community === null
        ? ('unavailable' as const)
        : guide
          ? part(client.get(guide, File, slow))
          : ('none' as const),
      part(
        client.get(
          `${base}/releases?per_page=${String(RELEASES)}`,
          Releases,
          slow,
        ),
      ),
      part(client.get(`${base}/stats/participation`, Participation, slow)),
      part(
        client.get(
          `${base}/pulls?state=closed&sort=updated&direction=desc&per_page=${String(PULLS)}`,
          ClosedPullRequests,
          slow,
        ),
      ),
      part(client.get(`${base}/contents/.github`, Folder, slow)),
      page.repository.has_issues
        ? part(client.get(startersPath(current), IssueResults, options))
        : ('none' as const),
    ]);
  return {
    page,
    fetchedAt: main.fetchedAt,
    stale: main.stale,
    renamedFrom: current.toLowerCase() === name.toLowerCase() ? null : name,
    readme: map(readme, ({ data }) => {
      const blocks = readMarkdown(textOf(data) ?? '');
      return {
        ...documentOf(data),
        introduction: introduction(blocks),
        outline: outline(blocks),
      };
    }),
    contributing: map(contributing, ({ data }) => ({
      ...documentOf(data),
      requirements: requirements(readMarkdown(textOf(data) ?? '')),
    })),
    releases: map(releases, ({ data }) => data.filter((r) => r.published_at)),
    weeks: map(weeks, ({ data }) => data.all),
    pulls: map(pulls, ({ data }) => summarizePulls(data)),
    setup: map(setup, ({ data }) => data),
    starters: map(starters, ({ data }) => ({
      total: data.total_count,
      issues: data.items,
    })),
  };
}

const startersPath = (name: string) =>
  `search/issues?${new URLSearchParams({
    q: `repo:${name} is:issue is:open ${STARTER_LABELS}`,
    sort: 'updated',
    per_page: String(STARTERS),
  }).toString()}`;

const map = <T extends object, U>(
  value: Part<T>,
  change: (value: T) => U,
): Part<U> => (typeof value === 'string' ? value : change(value));

/** Like `optional`, but says whether GitHub answered that there is nothing. */
export async function part<T>(
  request: Promise<Fetched<T>>,
): Promise<Part<Fetched<T>>> {
  try {
    return await request;
  } catch (error) {
    const { code } = LensError.from(error);
    if (code === 'cancelled' || code === 'session_expired') throw error;
    return code === 'not_found' ? 'none' : 'unavailable';
  }
}

/**
 * Turns the address of a file on github.com into the API path that reads it. An organization can
 * keep its guide in another repository, so the owner and name come from the address too.
 */
export function locate(address: string | null | undefined): string | null {
  if (!address) return null;
  const match =
    /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/blob\/[^/]+\/([^?#]+)$/.exec(
      address,
    );
  if (!match) return null;
  const [, owner = '', repo = '', path = ''] = match;
  return `repos/${owner}/${repo}/contents/${path}`;
}

const documentOf = (file: v.InferOutput<typeof File>): Document => ({
  path: file.path,
  url: file.html_url,
  unread: textOf(file) === null,
});

export function textOf(file: v.InferOutput<typeof File>): string | null {
  if (file.encoding !== 'base64') return null;
  try {
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), (c) =>
      c.charCodeAt(0),
    );
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

export function summarizePulls(
  pulls: v.InferOutput<typeof ClosedPullRequests>,
): PullRequestHistory {
  const outside = pulls.filter(
    (p) => p.user?.type === 'User' && !TEAM.has(p.author_association),
  );
  const merged = pulls.filter((p) => p.merged_at);
  const hours = merged
    .map(
      (p) =>
        (Date.parse(p.merged_at ?? '') - Date.parse(p.created_at)) / 3_600_000,
    )
    .sort((a, b) => a - b);
  const middle = hours.length / 2;
  const median =
    ((hours[Math.ceil(middle) - 1] ?? 0) + (hours[Math.floor(middle)] ?? 0)) /
    2;
  const closedAt = pulls.flatMap((p) => p.closed_at ?? []).sort();
  return {
    closed: pulls.length,
    merged: merged.length,
    outside: {
      closed: outside.length,
      merged: outside.filter((p) => p.merged_at).length,
    },
    medianHours: hours.length > 0 ? median : null,
    since: closedAt[0] ?? null,
  };
}
