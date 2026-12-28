import * as v from 'valibot';
import { LensError, type LensErrorData } from '../errors';
import type { GitHubClient } from './client';
import { part } from './research';
import { ActivityRepositories, ActivityResults, Profile } from './schemas';

/** A GitHub login. Nothing in it can end the word and add another part to a search. */
export const Login = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,38})$/),
);

export const PERIODS = {
  '30d': 'Past 30 days',
  '90d': 'Past 90 days',
  '12m': 'Past 12 months',
} as const;
/** One of the above, or a calendar year. */
export const Period = v.pipe(v.string(), v.regex(/^(?:30d|90d|12m|20\d\d)$/));
export const DEFAULT_PERIOD = '12m';

/**
 * Whole days in the person's own time zone, as moments. `to` is null when the period includes
 * today, so that new work keeps appearing.
 */
export function periodRange(period: string, now: number) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (/^\d{4}$/.test(period)) {
    const year = Number(period);
    return {
      from: new Date(year, 0, 1),
      to:
        year < today.getFullYear() ? new Date(year + 1, 0, 1, 0, 0, -1) : null,
    };
  }
  const from = new Date(today);
  if (period === '12m') from.setFullYear(from.getFullYear() - 1);
  else from.setDate(from.getDate() - (period === '90d' ? 89 : 29));
  return { from, to: null };
}

export const KINDS = {
  pull: 'Pull requests',
  issue: 'Issues',
  review: 'Reviews',
} as const;
export type Kind = keyof typeof KINDS;

/** Reviews of a person's own pull requests are not counted as reviews of someone's work. */
const WORDS: Record<Kind, (login: string) => string> = {
  pull: (login) => `is:pr author:${login}`,
  issue: (login) => `is:issue author:${login}`,
  review: (login) => `is:pr reviewed-by:${login} -author:${login}`,
};
const moment = (date: Date) => date.toISOString().replace('.000Z', 'Z');

export const activityQuery = (
  kind: Kind,
  login: string,
  { from, to }: { from: Date; to: Date | null },
) =>
  `${WORDS[kind](login)} is:public created:${to ? `${moment(from)}..${moment(to)}` : `>=${moment(from)}`}`;

export interface Activity {
  id: number;
  kind: Kind;
  title: string;
  url: string;
  /** `owner/name`, as GitHub names it now. */
  repository: string;
  state: 'open' | 'draft' | 'merged' | 'closed';
  /** When the issue or pull request was opened. GitHub's search does not tell when a review was made. */
  at: string;
}

export interface ActivityRepository {
  /** GitHub's ID, which survives renames. Null when details were not loaded. */
  id: number | null;
  name: string;
  /** Null when details were not loaded, so a fork cannot be told from an original. */
  relation: 'own' | 'fork' | 'other' | null;
  language: string | null;
  topics: string[];
  counts: Record<Kind, number>;
}

export interface Loaded {
  /** Every match on GitHub in the period. */
  total: number;
  /** Newest first. */
  items: Activity[];
  complete: boolean;
}

export interface ActivityReport {
  login: string;
  name: string | null;
  joined: string;
  period: string;
  from: string;
  to: string | null;
  work: Record<Kind, Loaded | 'unavailable'>;
  /** Most active first. */
  repositories: ActivityRepository[];
  fetchedAt: number;
  stale: LensErrorData | null;
}

const PAGE = 100;
/** GitHub returns at most 100 per request. */
const REPOSITORIES_PER_SEARCH = 24;
const REPOSITORY_SEARCHES = 2;

export async function loadActivity(
  client: GitHubClient,
  target: { login: string; period: string },
  /** Pages of 100 for each kind of work. Three kinds and the repositories share GitHub's search limit. */
  {
    maxPages,
    ...options
  }: { signal: AbortSignal; force: boolean; maxPages: number },
): Promise<ActivityReport> {
  const range = periodRange(target.period, Date.now());
  const search = (kind: Kind, page: number) =>
    client.get(
      `search/issues?${new URLSearchParams({
        q: activityQuery(kind, target.login, range),
        sort: 'created',
        per_page: String(PAGE),
        page: String(page),
      }).toString()}`,
      ActivityResults,
      options,
    );
  const load = async (kind: Kind) => {
    const first = await part(search(kind, 1));
    if (typeof first === 'string') return null;
    const total = first.data.total_count;
    const more = Math.min(maxPages, Math.ceil(total / PAGE)) - 1;
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, more) }, (_, i) =>
        part(search(kind, i + 2)),
      ),
    );
    // A page that failed leaves a gap, so nothing after it counts as loaded.
    const gap = rest.findIndex((page) => typeof page === 'string');
    const pages = [first, ...rest.slice(0, gap < 0 ? undefined : gap)].filter(
      (page) => typeof page !== 'string',
    );
    const items = new Map<number, Activity>();
    for (const page of pages) {
      for (const item of page.data.items) {
        const repository = /^https:\/\/github\.com\/([^/]+\/[^/]+)\//.exec(
          item.html_url,
        )?.[1];
        if (!repository) continue;
        items.set(item.id, {
          id: item.id,
          kind,
          title: item.title,
          url: item.html_url,
          repository,
          state: item.pull_request?.merged_at
            ? 'merged'
            : item.state === 'open' && item.draft
              ? 'draft'
              : item.state,
          at: item.created_at,
        });
      }
    }
    return {
      loaded: {
        total,
        items: [...items.values()].sort(
          (a, b) => b.at.localeCompare(a.at) || b.id - a.id,
        ),
        complete:
          items.size >= total && !pages.some((p) => p.data.incomplete_results),
      },
      pages,
    };
  };

  const [profile, pull, issue, review] = await Promise.all([
    client.get(`users/${target.login}`, Profile, options),
    load('pull'),
    load('issue'),
    load('review'),
  ]);
  if (!pull && !issue && !review) {
    // Asks again so that the person learns why, for example that the limit was reached.
    await search('pull', 1);
    throw new LensError('network');
  }
  const work = {
    pull: pull?.loaded ?? ('unavailable' as const),
    issue: issue?.loaded ?? ('unavailable' as const),
    review: review?.loaded ?? ('unavailable' as const),
  };
  const items = itemsOf(work);
  const names = [...countByRepository(items)];
  const details = await loadRepositories(
    client,
    names.map(([name]) => name),
    options,
  );
  const answers = [
    profile,
    ...[pull, issue, review].flatMap((kind) => kind?.pages ?? []),
  ];
  return {
    login: profile.data.login,
    name: profile.data.name,
    joined: profile.data.created_at,
    period: target.period,
    from: range.from.toISOString(),
    to: range.to?.toISOString() ?? null,
    work,
    repositories: names.map(([name, counts]) => {
      const known = details.get(name.toLowerCase());
      const own =
        name.split('/')[0]?.toLowerCase() === profile.data.login.toLowerCase();
      return {
        id: known?.id ?? null,
        name,
        relation: !own ? 'other' : !known ? null : known.fork ? 'fork' : 'own',
        language: known?.language ?? null,
        topics: known?.topics ?? [],
        counts,
      };
    }),
    fetchedAt: Math.min(...answers.map((a) => a.fetchedAt)),
    stale: answers.find((a) => a.stale)?.stale ?? null,
  };
}

/** Work per repository, busiest first, then by name so that the order never changes by itself. */
function countByRepository(items: Activity[]) {
  const counts = new Map<string, Record<Kind, number>>();
  for (const { repository, kind } of items) {
    const count = counts.get(repository) ?? { pull: 0, issue: 0, review: 0 };
    count[kind]++;
    counts.set(repository, count);
  }
  const sum = (c: Record<Kind, number>) => c.pull + c.issue + c.review;
  return [...counts].sort(
    ([a, x], [b, y]) => sum(y) - sum(x) || a.localeCompare(b, 'en'),
  );
}

/** One search returns the details of many repositories, where asking for each would use the limit. */
async function loadRepositories(
  client: GitHubClient,
  names: string[],
  options: { signal: AbortSignal; force: boolean },
) {
  const groups = Array.from({ length: REPOSITORY_SEARCHES }, (_, i) =>
    names.slice(i * REPOSITORIES_PER_SEARCH, (i + 1) * REPOSITORIES_PER_SEARCH),
  ).filter((group) => group.length > 0);
  const found = await Promise.all(
    groups.map((group) =>
      part(
        client.get(
          `search/repositories?${new URLSearchParams({
            q: `${group.map((name) => `repo:${name}`).join(' ')} fork:true`,
            per_page: String(REPOSITORIES_PER_SEARCH),
          }).toString()}`,
          ActivityRepositories,
          options,
        ),
      ),
    ),
  );
  return new Map(
    found
      .flatMap((page) => (typeof page === 'string' ? [] : page.data.items))
      .map((r) => [r.full_name.toLowerCase(), r]),
  );
}

export const itemsOf = (work: ActivityReport['work']) =>
  (Object.keys(KINDS) as Kind[])
    .flatMap((kind) => {
      const loaded = work[kind];
      return loaded === 'unavailable' ? [] : loaded.items;
    })
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);

/** The start of the time for which every match was loaded, or null when nothing is certain. */
export function coveredSince(
  report: ActivityReport,
  kind: Kind,
): string | null {
  const loaded = report.work[kind];
  if (loaded === 'unavailable') return null;
  return loaded.complete ? report.from : (loaded.items.at(-1)?.at ?? null);
}

export interface Bucket {
  /** Local date on which it starts. */
  start: Date;
  count: number;
}

/** Work per day, week or month of the period, by the date it was opened in local time. */
export function buckets(
  report: ActivityReport,
  items: Activity[],
  now: number,
): { unit: 'day' | 'week' | 'month'; buckets: Bucket[] } {
  const unit =
    report.period === '30d'
      ? 'day'
      : report.period === '90d'
        ? 'week'
        : 'month';
  const end = report.to ? Date.parse(report.to) : now;
  const start = new Date(report.from);
  if (unit === 'month') start.setDate(1);
  const list: Bucket[] = [];
  while (start.getTime() <= end) {
    list.push({ start: new Date(start), count: 0 });
    // Steps by calendar date, because a day can last 23 or 25 hours.
    if (unit === 'month') start.setMonth(start.getMonth() + 1);
    else start.setDate(start.getDate() + (unit === 'week' ? 7 : 1));
  }
  for (const { at } of items) {
    const time = Date.parse(at);
    const bucket = list.findLast((b) => b.start.getTime() <= time);
    if (bucket) bucket.count++;
  }
  return { unit, buckets: list };
}

export const GOAL_KINDS = {
  pulls: 'Pull requests opened',
  merged: 'Pull requests merged',
  issues: 'Issues opened',
  reviews: 'Pull requests reviewed',
  repositories: 'Other people’s projects',
} as const;
export type GoalKind = keyof typeof GOAL_KINDS;

export const MilestoneSchema = v.object({
  id: v.pipe(v.string(), v.uuid()),
  login: Login,
  kind: v.picklist(Object.keys(GOAL_KINDS) as [GoalKind, ...GoalKind[]]),
  target: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(1000)),
  /** A local date. Work opened on or after it counts. */
  since: v.pipe(v.string(), v.isoDate()),
});
export type Milestone = v.InferOutput<typeof MilestoneSchema>;

/** How far a goal is, or null when the loaded data does not reach back far enough to know. */
export function progress(
  { kind, since }: Pick<Milestone, 'kind' | 'since'>,
  report: ActivityReport,
): number | null {
  const start = new Date(`${since}T00:00:00`).getTime();
  const needs: Kind[] =
    kind === 'issues'
      ? ['issue']
      : kind === 'reviews'
        ? ['review']
        : kind === 'repositories'
          ? ['pull', 'issue', 'review']
          : ['pull'];
  const known = needs.every((need) => {
    const from = coveredSince(report, need);
    return from !== null && Date.parse(from) <= start;
  });
  if (!known || report.to) return null;
  const items = itemsOf(report.work).filter(
    (item) => needs.includes(item.kind) && Date.parse(item.at) >= start,
  );
  if (kind === 'merged')
    return items.filter((item) => item.state === 'merged').length;
  if (kind !== 'repositories') return items.length;
  const others = new Set(
    report.repositories
      .filter((r) => r.relation === 'other')
      .map((r) => r.name),
  );
  return new Set(items.map((i) => i.repository).filter((n) => others.has(n)))
    .size;
}

/** A spreadsheet runs a cell that starts with one of these characters, so it is made plain text. */
const cell = (text: string) =>
  `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;

export const toCsv = (report: ActivityReport) =>
  [
    ['Type', 'State', 'Opened (UTC)', 'Repository', 'Title', 'Address'],
    ...itemsOf(report.work).map((item) => [
      item.kind === 'review'
        ? 'Reviewed pull request'
        : item.kind === 'pull'
          ? 'Pull request'
          : 'Issue',
      item.state,
      item.at,
      item.repository,
      item.title,
      item.url,
    ]),
  ]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');

/** The same data with what is missing from it, for other programs. */
export const toJson = (report: ActivityReport) =>
  JSON.stringify(
    {
      source: 'GitHub search, public data only',
      login: report.login,
      from: report.from,
      to: report.to ?? new Date(report.fetchedAt).toISOString(),
      loadedAt: new Date(report.fetchedAt).toISOString(),
      coverage: Object.fromEntries(
        Object.entries(report.work).map(([kind, loaded]) => [
          kind,
          loaded === 'unavailable'
            ? loaded
            : { onGitHub: loaded.total, included: loaded.items.length },
        ]),
      ),
      repositories: report.repositories,
      items: itemsOf(report.work),
    },
    null,
    2,
  );

/** Local date as `YYYY-MM-DD`. */
export const localDate = (date: Date) =>
  [
    String(date.getFullYear()),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
