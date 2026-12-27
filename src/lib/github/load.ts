import type * as v from 'valibot';
import { LensError, type LensErrorData } from '../errors';
import type { GitHubPage } from '../page';
import type { Fetched, GitHubClient } from './client';
import {
  Community,
  Events,
  Issue,
  Languages,
  Profile,
  ProfileRepositories,
  PullRequest,
  PullRequestIds,
  Repository,
} from './schemas';

/** `null` in any field below means GitHub did not provide it, and is shown as unavailable. */
export interface RepositoryData {
  kind: 'repository';
  repository: v.InferOutput<typeof Repository>;
  languages: v.InferOutput<typeof Languages> | null;
  community: v.InferOutput<typeof Community>['files'] | null;
  openPullRequests: number | null;
}
export interface IssueData {
  kind: 'issue';
  issue: v.InferOutput<typeof Issue>;
}
export interface PullRequestData {
  kind: 'pull';
  pull: v.InferOutput<typeof PullRequest>;
}
export interface Activity {
  events: number;
  since: string | null;
  pullRequestsOpened: number;
  reviews: number;
  issuesOpened: number;
  comments: number;
  pushes: number;
  repositories: number;
}
export interface ProfileData {
  kind: 'profile';
  profile: v.InferOutput<typeof Profile>;
  repositories: v.InferOutput<typeof ProfileRepositories> | null;
  activity: Activity | null;
}
export type PageData =
  RepositoryData | IssueData | PullRequestData | ProfileData;

export interface LoadedPage {
  data: PageData;
  fetchedAt: number;
  stale: LensErrorData | null;
}

interface Options {
  signal: AbortSignal;
  force: boolean;
}

export async function loadPage(
  client: GitHubClient,
  page: GitHubPage,
  options: Options,
): Promise<LoadedPage> {
  switch (page.kind) {
    case 'repository': {
      const base = `repos/${page.owner}/${page.repo}`;
      const [main, languages, community, pulls] = await Promise.all([
        client.get(base, Repository, options),
        optional(client.get(`${base}/languages`, Languages, options)),
        optional(client.get(`${base}/community/profile`, Community, options)),
        optional(
          // One result per page makes the last page number the total.
          client.get(
            `${base}/pulls?state=open&per_page=1`,
            PullRequestIds,
            options,
          ),
        ),
      ]);
      return result(main, {
        kind: 'repository',
        repository: main.data,
        languages: languages?.data ?? null,
        community: community?.data.files ?? null,
        openPullRequests: pulls && (pulls.lastPage ?? pulls.data.length),
      });
    }
    case 'issue': {
      const main = await client.get(
        `repos/${page.owner}/${page.repo}/issues/${String(page.number)}`,
        Issue,
        options,
      );
      return result(main, { kind: 'issue', issue: main.data });
    }
    case 'pull': {
      const main = await client.get(
        `repos/${page.owner}/${page.repo}/pulls/${String(page.number)}`,
        PullRequest,
        options,
      );
      return result(main, { kind: 'pull', pull: main.data });
    }
    case 'profile': {
      const base = `users/${page.login}`;
      const [main, repositories, events] = await Promise.all([
        client.get(base, Profile, options),
        optional(
          client.get(
            `${base}/repos?sort=pushed&per_page=5`,
            ProfileRepositories,
            options,
          ),
        ),
        optional(
          client.getPages(`${base}/events/public?per_page=100`, Events, {
            ...options,
            maxPages: 2,
          }),
        ),
      ]);
      return result(main, {
        kind: 'profile',
        profile: main.data,
        repositories: repositories?.data ?? null,
        activity: events && summarize(events.items),
      });
    }
  }
}

const result = (main: Fetched<unknown>, data: PageData): LoadedPage => ({
  data,
  fetchedAt: main.fetchedAt,
  stale: main.stale,
});

/** Secondary details may fail without hiding the page. */
async function optional<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    const { code } = LensError.from(error);
    if (code === 'cancelled' || code === 'session_expired') throw error;
    return null;
  }
}

export function summarize(events: v.InferOutput<typeof Events>): Activity {
  const count = (type: string, action?: string) =>
    events.filter(
      (e) => e.type === type && (!action || e.payload.action === action),
    ).length;
  return {
    events: events.length,
    since: events.at(-1)?.created_at ?? null,
    pullRequestsOpened: count('PullRequestEvent', 'opened'),
    reviews: count('PullRequestReviewEvent'),
    issuesOpened: count('IssuesEvent', 'opened'),
    comments:
      count('IssueCommentEvent') + count('PullRequestReviewCommentEvent'),
    pushes: count('PushEvent'),
    repositories: new Set(events.map((e) => e.repo.name)).size,
  };
}
