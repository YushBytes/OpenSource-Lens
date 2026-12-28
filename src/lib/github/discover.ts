import { LensError, type LensErrorData } from '../errors';
import type { Profile } from '../library';
import { planSearches, rank, type Recommendation } from '../recommend';
import type { GitHubClient } from './client';
import {
  ProfileRepositories,
  SearchResults,
  type RepositorySummary,
} from './schemas';
import { buildQuery, searchPath, type Filters } from './search';

export interface SearchPage {
  repositories: RepositorySummary[];
  total: number;
  /** GitHub ran out of time and returned only some of the matches. */
  incomplete: boolean;
  fetchedAt: number;
  stale: LensErrorData | null;
}

export interface Recommendations {
  items: Recommendation[];
  /** How many different repositories were compared, and from how many searches. */
  compared: number;
  searches: number;
  failedSearches: number;
  fetchedAt: number;
  stale: LensErrorData | null;
}

export interface Suggestion {
  languages: string[];
  topics: string[];
  repositories: number;
}

const HOUR_MS = 60 * 60_000;
const MAX_RECOMMENDATIONS = 24;

export async function search(
  client: GitHubClient,
  filters: Filters,
  options: { signal: AbortSignal; force: boolean },
): Promise<SearchPage> {
  const query = buildQuery(filters, Date.now());
  if (!query) throw new LensError('invalid_search');
  const found = await client.get(
    searchPath(query, filters),
    SearchResults,
    options,
  );
  return {
    repositories: found.data.items,
    total: found.data.total_count,
    incomplete: found.data.incomplete_results,
    fetchedAt: found.fetchedAt,
    stale: found.stale,
  };
}

export async function recommend(
  client: GitHubClient,
  profile: Profile,
  limit: number,
  options: { signal: AbortSignal; force: boolean },
): Promise<Recommendations> {
  const now = Date.now();
  const searches = planSearches(profile, limit, now);
  const results = await Promise.allSettled(
    searches.map((plan) =>
      client.get(searchPath(plan.query, { perPage: 50 }), SearchResults, {
        ...options,
        freshMs: HOUR_MS,
      }),
    ),
  );
  const errors = results.flatMap((r) =>
    r.status === 'rejected' ? [LensError.from(r.reason)] : [],
  );
  const fatal = errors.find(
    ({ code }) => code === 'cancelled' || code === 'session_expired',
  );
  if (fatal ?? errors.length === results.length) {
    throw fatal ?? errors[0] ?? new LensError('internal');
  }
  const found = results.flatMap((result, index) =>
    result.status === 'fulfilled'
      ? [{ ...result.value, plan: searches[index] }]
      : [],
  );
  const ranked = rank(
    found.flatMap(({ data, plan }) =>
      data.items.map((repository) => ({
        repository,
        goodFirstIssues: plan?.goodFirstIssues ?? false,
        helpWanted: plan?.helpWanted ?? false,
      })),
    ),
    profile,
    now,
  );
  return {
    items: ranked.slice(0, MAX_RECOMMENDATIONS),
    compared: ranked.length,
    searches: searches.length,
    failedSearches: errors.length,
    fetchedAt: Math.min(...found.map((f) => f.fetchedAt)),
    stale: found.find((f) => f.stale)?.stale ?? null,
  };
}

/** Reads the person's public repositories. Called only after they ask for it. */
export async function suggestProfile(
  client: GitHubClient,
  login: string,
  options: { signal: AbortSignal; force: boolean },
): Promise<Suggestion> {
  const { data } = await client.get(
    `users/${login}/repos?sort=pushed&per_page=100`,
    ProfileRepositories,
    options,
  );
  const own = data.filter((repository) => !repository.fork);
  const top = (values: string[], count: number) => {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, count)
      .map(([value]) => value);
  };
  return {
    languages: top(
      own.flatMap(({ language }) => language ?? []),
      5,
    ),
    topics: top(
      own.flatMap(({ topics }) => topics),
      8,
    ),
    repositories: own.length,
  };
}
