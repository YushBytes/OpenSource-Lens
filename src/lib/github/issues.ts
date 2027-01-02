import * as v from 'valibot';
import { LensError, type LensErrorData } from '../errors';
import {
  issueSignals,
  rankIssues,
  type IssueCandidate,
  type IssueMatch,
} from '../match';
import { requirements, readMarkdown, type Requirement } from '../markdown';
import type { Profile } from '../library';
import { findOffer } from '../offer';
import { Name } from '../page';
import type { Fetched, GitHubClient } from './client';
import { locate, part, textOf, type Document, type Part } from './research';
import {
  Community,
  File,
  Issue,
  IssueResults,
  Repository,
  Timeline,
  type RepositorySummary,
} from './schemas';
import { ACTIVITY, daysAgo, Language } from './search';

export const ISSUE_PAGE_SIZE = 50;
export const MAX_ISSUE_PAGE = 1000 / ISSUE_PAGE_SIZE;
/** GitHub reads several `repo:` words as "any of these". Tested live with up to 24. */
const REPOSITORIES_PER_SEARCH = 24;
const MAX_SEARCHES = 3;
/** One project that labels everything must not fill the page. */
export const PER_REPOSITORY = 3;

export const SCOPES = {
  recommended: 'Recommended for me',
  saved: 'Saved repositories',
  all: 'All of GitHub',
  repo: 'One repository',
} as const;
export type Scope = keyof typeof SCOPES;

export const ISSUE_SORTS = {
  match: { name: 'Best match for me', param: 'updated' },
  updated: { name: 'Recently updated', param: 'updated' },
  created: { name: 'Newest', param: 'created' },
  comments: { name: 'Most discussed', param: 'comments' },
} as const;
export type IssueSort = keyof typeof ISSUE_SORTS;

const keys = <T extends object>(object: T) =>
  Object.keys(object) as [keyof T & string, ...(keyof T & string)[]];

/** Quotes and commas would end the label early, so they cannot be part of one. */
export const LabelName = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^[^",\\\p{Cc}]{1,50}$/u),
);
const Window = v.nullable(v.picklist(keys(ACTIVITY)));

export const IssueFiltersSchema = v.object({
  text: v.pipe(v.string(), v.maxLength(150)),
  scope: v.picklist(keys(SCOPES)),
  repo: v.nullable(
    v.pipe(
      v.string(),
      v.check((name) => {
        const [owner, repo, more] = name.split('/');
        return v.is(Name, owner) && v.is(Name, repo) && more === undefined;
      }),
    ),
  ),
  languages: v.pipe(v.array(Language), v.maxLength(5)),
  labels: v.pipe(v.array(LabelName), v.maxLength(5)),
  unassigned: v.boolean(),
  created: Window,
  updated: Window,
  state: v.picklist(['open', 'closed']),
  sort: v.picklist(keys(ISSUE_SORTS)),
  page: v.pipe(
    v.number(),
    v.integer(),
    v.minValue(1),
    v.maxValue(MAX_ISSUE_PAGE),
  ),
});
export type IssueFilters = v.InferOutput<typeof IssueFiltersSchema>;

export const NO_ISSUE_FILTERS: IssueFilters = {
  text: '',
  scope: 'all',
  repo: null,
  languages: [],
  labels: [],
  unassigned: false,
  created: null,
  updated: null,
  state: 'open',
  sort: 'match',
  page: 1,
};

/** Where someone starts before they have chosen anything. */
export const startingFilters = (profile: Profile | null): IssueFilters => ({
  ...NO_ISSUE_FILTERS,
  scope: profile ? 'recommended' : 'all',
  labels:
    profile?.level === 'experienced'
      ? ['help wanted']
      : profile?.level === 'new'
        ? ['good first issue']
        : ['good first issue', 'help wanted'],
  unassigned: true,
  updated: profile ? null : 'month',
});

/** One repository is searched whole. Its languages are kept for when the search widens again. */
export const usedLanguages = ({ scope, languages }: IssueFilters) =>
  scope === 'repo' ? [] : languages;

/** Private repositories are always excluded, whatever a token allows. */
export function issueQuery(
  filters: IssueFilters,
  repositories: string[],
  now: number,
): string {
  const { labels, created, updated } = filters;
  const quote = (text: string) => (text.includes(' ') ? `"${text}"` : text);
  return [
    filters.text.trim().replace(/\s+/g, ' '),
    `is:issue is:${filters.state} is:public archived:false`,
    ...repositories.map((name) => `repo:${name}`),
    ...usedLanguages(filters).map((name) => `language:${quote(name)}`),
    labels.length > 0 && `label:${labels.map((l) => `"${l}"`).join(',')}`,
    filters.unassigned && 'no:assignee',
    created && `created:>=${daysAgo(ACTIVITY[created].days, now)}`,
    updated && `updated:>=${daysAgo(ACTIVITY[updated].days, now)}`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function toIssueParams(filters: IssueFilters): URLSearchParams {
  const params = new URLSearchParams({ scope: filters.scope });
  const set = (name: string, value: string | number | null | false) => {
    if (value !== null && value !== false && value !== '')
      params.set(name, String(value));
  };
  set('q', filters.text);
  set('repo', filters.scope === 'repo' && filters.repo);
  for (const name of filters.languages) params.append('language', name);
  for (const name of filters.labels) params.append('label', name);
  set('free', filters.unassigned && 1);
  set('created', filters.created);
  set('updated', filters.updated);
  set('state', filters.state === 'closed' && 'closed');
  set('sort', filters.sort !== 'match' && filters.sort);
  set('page', filters.page > 1 && filters.page);
  return params;
}

/** Anything in the address that is not a valid filter is ignored. */
export function fromIssueParams(params: URLSearchParams): IssueFilters {
  const candidate: Record<string, unknown> = {
    text: params.get('q') ?? '',
    scope: params.get('scope'),
    repo: params.get('repo'),
    languages: params.getAll('language'),
    labels: params.getAll('label'),
    unassigned: params.has('free'),
    created: params.get('created'),
    updated: params.get('updated'),
    state: params.get('state') ?? 'open',
    sort: params.get('sort') ?? 'match',
    page: Number(params.get('page') ?? 1),
  };
  const filters = { ...NO_ISSUE_FILTERS };
  for (const [name, schema] of Object.entries(IssueFiltersSchema.entries)) {
    const parsed = v.safeParse(schema, candidate[name]);
    if (parsed.success) Object.assign(filters, { [name]: parsed.output });
  }
  return filters;
}

export interface IssuePage {
  /** `activity` is what an earlier look at the conversation found, if there was one. */
  items: (IssueMatch & { activity: IssueActivity | null })[];
  /** Every match on GitHub, before anything below is left out. */
  total: number;
  ignored: number;
  /** Left out because their repository already has enough on this page. */
  repeated: number;
  /** Pages GitHub can serve. Several searches cannot be paged together. */
  pages: number;
  /** How many repositories were searched, and how many did not fit. */
  searched: number | null;
  skipped: number;
  incomplete: boolean;
  fetchedAt: number;
  stale: LensErrorData | null;
}

export async function searchIssues(
  client: GitHubClient,
  filters: IssueFilters,
  {
    known,
    profile,
    ignored,
    ...options
  }: {
    signal: AbortSignal;
    force: boolean;
    /** The repositories to search in, or `null` for all of GitHub. */
    known: RepositorySummary[] | null;
    profile: Profile | null;
    ignored: ReadonlySet<number>;
  },
): Promise<IssuePage> {
  const now = Date.now();
  const names =
    filters.scope === 'repo'
      ? [filters.repo ?? '']
      : (known?.map((r) => r.full_name) ?? null);
  const used = names?.slice(0, REPOSITORIES_PER_SEARCH * MAX_SEARCHES) ?? null;
  const groups: string[][] = used ? [] : [[]];
  for (let i = 0; used && i < used.length; i += REPOSITORIES_PER_SEARCH) {
    groups.push(used.slice(i, i + REPOSITORIES_PER_SEARCH));
  }
  const page = groups.length > 1 ? 1 : filters.page;
  const found = await Promise.all(
    groups.map((group) =>
      client.get(
        `search/issues?${new URLSearchParams({
          q: issueQuery(filters, group, now),
          sort: ISSUE_SORTS[filters.sort].param,
          per_page: String(ISSUE_PAGE_SIZE),
          page: String(page),
        }).toString()}`,
        IssueResults,
        options,
      ),
    ),
  );

  const byName = new Map(
    known?.map((r) => [r.full_name.toLowerCase(), r]) ?? [],
  );
  const candidates = new Map<number, IssueCandidate>();
  for (const issue of found.flatMap((f) => f.data.items)) {
    // GitHub's API treats pull requests as issues; only the address tells them apart for sure.
    const name = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/\d+$/.exec(
      issue.html_url,
    )?.[1];
    // Update bots keep this one open as their own list. It is often labeled, but never work to take.
    if (!name || issue.title === 'Dependency Dashboard') continue;
    candidates.set(issue.id, {
      issue,
      repository: name,
      details: byName.get(name.toLowerCase()) ?? null,
      languages: usedLanguages(filters),
    });
  }
  const all = [...candidates.values()];
  const wanted = all.filter(({ issue }) => !ignored.has(issue.id));
  const ordered =
    filters.sort === 'match'
      ? rankIssues(wanted, profile, now)
      : wanted
          .map((c) => ({ ...c, signals: issueSignals(c, profile, now) }))
          .sort(
            (a, b) =>
              compare(filters.sort, a.issue, b.issue) ||
              a.issue.id - b.issue.id,
          );
  const counts = new Map<string, number>();
  const items =
    filters.scope === 'repo' || filters.sort !== 'match'
      ? ordered
      : ordered.filter(({ repository }) => {
          const count = (counts.get(repository) ?? 0) + 1;
          counts.set(repository, count);
          return count <= PER_REPOSITORY;
        });
  const total = found.reduce((sum, f) => sum + f.data.total_count, 0);
  return {
    items: await Promise.all(
      items.map(async (item) => ({
        ...item,
        activity: await knownActivity(
          client,
          item.repository,
          item.issue.number,
        ),
      })),
    ),
    total,
    ignored: all.length - wanted.length,
    repeated: ordered.length - items.length,
    pages:
      groups.length > 1
        ? 1
        : Math.min(MAX_ISSUE_PAGE, Math.ceil(total / ISSUE_PAGE_SIZE)),
    searched: used?.length ?? null,
    skipped: (names?.length ?? 0) - (used?.length ?? 0),
    incomplete: found.some((f) => f.data.incomplete_results),
    fetchedAt: Math.min(...found.map((f) => f.fetchedAt), now),
    stale: found.find((f) => f.stale)?.stale ?? null,
  };
}

function compare(
  sort: IssueSort,
  a: IssueCandidate['issue'],
  b: IssueCandidate['issue'],
) {
  if (sort === 'comments') return b.comments - a.comments;
  return sort === 'created'
    ? b.created_at.localeCompare(a.created_at)
    : b.updated_at.localeCompare(a.updated_at);
}

export interface LinkedPull {
  title: string;
  url: string;
  state: 'open' | 'merged' | 'closed';
}
/** What a conversation shows about whether someone is already on an issue. */
export interface IssueActivity {
  /** Events that were looked at. */
  events: number;
  /** Everything, its first and last 100 events, or only the first 100. */
  read: 'all' | 'ends' | 'start';
  fetchedAt: number;
  /** GitHub could not be asked again, so newer events can be missing. */
  stale: boolean;
  /** Pull requests that mention the issue: open ones first, then the latest mention. */
  pulls: LinkedPull[];
  /** The latest comment that reads as an offer, with the sentence that does. */
  offer: { login: string; at: string; url: string; text: string } | null;
  /** How many people wrote such a comment. */
  offered: number;
  /** The latest comment by someone GitHub lists as part of the team. */
  team: { login: string; at: string } | null;
}
export interface IssueBrief {
  issue: v.InferOutput<typeof Issue>;
  repository: v.InferOutput<typeof Repository> | null;
  history: Part<IssueActivity>;
  guide: Part<Document & { requirements: Requirement[] }>;
  fetchedAt: number;
  stale: LensErrorData | null;
}

export async function loadIssue(
  client: GitHubClient,
  { owner, repo, number }: { owner: string; repo: string; number: number },
  options: { signal: AbortSignal; force: boolean },
): Promise<IssueBrief> {
  const base = `repos/${owner}/${repo}`;
  const path = `${base}/issues/${String(number)}`;
  const main = await client.get(path, Issue, options);
  if (!main.data.html_url.includes('/issues/'))
    throw new LensError('not_found');
  const [repository, history, guide] = await Promise.all([
    part(client.get(base, Repository, options)),
    part(loadIssueActivity(client, { owner, repo, number }, options)),
    loadGuide(client, base, options),
  ]);
  return {
    issue: main.data,
    repository: typeof repository === 'string' ? null : repository.data,
    history,
    guide,
    fetchedAt: main.fetchedAt,
    stale: main.stale,
  };
}

export async function loadGuide(
  client: GitHubClient,
  base: string,
  options: { signal: AbortSignal; force: boolean },
): Promise<IssueBrief['guide']> {
  const slow = { ...options, freshMs: 60 * 60_000 };
  const community = await part(
    client.get(`${base}/community/profile`, Community, slow),
  );
  if (typeof community === 'string') return 'unavailable';
  const path = locate(community.data.files.contributing?.html_url);
  if (!path) return 'none';
  const file = await part(client.get(path, File, slow));
  if (typeof file === 'string') return file;
  const text = textOf(file.data);
  return {
    path: file.data.path,
    url: file.data.html_url,
    unread: text === null,
    requirements: requirements(readMarkdown(text ?? '')),
  };
}

const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

interface History {
  events: v.InferOutput<typeof Timeline>;
  read: IssueActivity['read'];
  fetchedAt: number;
  stale: boolean;
}
type Page = Fetched<v.InferOutput<typeof Timeline>>;

const timelinePath = (path: string, page: number) =>
  `${path}/timeline?per_page=100&page=${String(page)}`;

/** The first and the last page hold how it began and where it stands now. */
async function readEnds(
  first: Page,
  at: (page: number) => Promise<Page | null>,
): Promise<History> {
  const pages = first.lastPage ?? 1;
  const last = pages > 1 ? await at(pages) : null;
  return {
    events: [...first.data, ...(last?.data ?? [])],
    read: pages > 1 && !last ? 'start' : pages > 2 ? 'ends' : 'all',
    fetchedAt: Math.min(first.fetchedAt, last?.fetchedAt ?? Infinity),
    stale: first.stale !== null || !!last?.stale,
  };
}

/** Fails when the first page does. Without the last one, what was read is still worth showing. */
export async function readTimeline(
  client: GitHubClient,
  path: string,
  options: { signal: AbortSignal; force: boolean },
): Promise<History> {
  const at = (page: number) =>
    client.get(timelinePath(path, page), Timeline, options);
  return readEnds(await at(1), async (page) => {
    const last = await part(at(page));
    return typeof last === 'string' ? null : last;
  });
}

/** What the conversation shows, for one or two requests. */
export async function loadIssueActivity(
  client: GitHubClient,
  { owner, repo, number }: { owner: string; repo: string; number: number },
  options: { signal: AbortSignal; force: boolean },
): Promise<IssueActivity> {
  return summarizeHistory(
    await readTimeline(
      client,
      `repos/${owner}/${repo}/issues/${String(number)}`,
      options,
    ),
  );
}

/** The same from saved copies only, so that a list can show it without any request. */
async function knownActivity(
  client: GitHubClient,
  repository: string,
  number: number,
): Promise<IssueActivity | null> {
  const at = (page: number) =>
    client.peek(
      timelinePath(`repos/${repository}/issues/${String(number)}`, page),
      Timeline,
    );
  const first = await at(1);
  return first && summarizeHistory(await readEnds(first, at));
}

/** Why finding nothing would prove nothing, or `null` when everything was read and is current. */
export function activityGap(
  { read, stale, fetchedAt }: IssueActivity,
  issue: { updated_at: string },
): string | null {
  if (Date.parse(issue.updated_at) > fetchedAt)
    return 'The issue changed after this was read.';
  if (stale) return 'GitHub did not answer, so this is a saved copy.';
  if (read === 'ends')
    return 'This is a long conversation. Only its first and last 100 events were read.';
  return read === 'start'
    ? 'Only the first 100 events could be read, not the latest.'
    : null;
}

export function summarizeHistory({
  events,
  ...history
}: History): IssueActivity {
  const pulls = new Map<string, LinkedPull>();
  for (const { source } of events) {
    const issue = source?.issue;
    if (!issue?.pull_request) continue;
    pulls.set(issue.html_url, {
      title: issue.title,
      url: issue.html_url,
      state: issue.pull_request.merged_at ? 'merged' : issue.state,
    });
  }
  const comments = events.flatMap((e) =>
    e.event === 'commented' && e.user && e.created_at && e.html_url
      ? [
          {
            login: e.user.login,
            at: e.created_at,
            url: e.html_url,
            body: e.body ?? '',
            team: TEAM.has(e.author_association ?? ''),
          },
        ]
      : [],
  );
  const offers = comments.flatMap(({ login, at, url, body }) => {
    const text = findOffer(body);
    return text ? [{ login, at, url, text }] : [];
  });
  const team = comments.filter((c) => c.team).at(-1);
  const order = ['open', 'merged', 'closed'];
  return {
    ...history,
    events: events.length,
    pulls: [...pulls.values()]
      .reverse()
      .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state)),
    offer: offers.at(-1) ?? null,
    offered: new Set(offers.map((o) => o.login)).size,
    team: team ? { login: team.login, at: team.at } : null,
  };
}
