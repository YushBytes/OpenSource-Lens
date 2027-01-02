import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LensError } from '../errors';
import { EMPTY_PROFILE } from '../library';
import { makeIssue, makeRepository } from '../testing';
import type { GitHubClient } from './client';
import {
  activityGap,
  fromIssueParams,
  issueQuery,
  loadIssue,
  loadIssueActivity,
  NO_ISSUE_FILTERS,
  searchIssues,
  startingFilters,
  summarizeHistory,
  toIssueParams,
  type IssueFilters,
} from './issues';

const NOW = Date.parse('2026-12-28T00:00:00Z');
const get = vi.fn();
const peek = vi.fn();
const client = { get, peek } as unknown as GitHubClient;
const options = {
  signal: new AbortController().signal,
  force: false,
  known: null,
  profile: null,
  ignored: new Set<number>(),
};
const found = (items: unknown[], total = items.length) => ({
  data: { total_count: total, incomplete_results: false, items },
  fetchedAt: 5,
  stale: null,
});

beforeEach(() => {
  get.mockReset();
  peek.mockReset().mockResolvedValue(null);
});

const full: IssueFilters = {
  text: 'crash',
  scope: 'repo',
  repo: 'octo/demo',
  languages: ['Rust', 'Jupyter Notebook'],
  labels: ['good first issue', 'E-easy'],
  unassigned: true,
  created: 'year',
  updated: 'week',
  state: 'closed',
  sort: 'comments',
  page: 2,
};

it('builds the query that GitHub documents', () => {
  expect(issueQuery(full, ['octo/demo', 'octo/two'], NOW)).toBe(
    'crash is:issue is:closed is:public archived:false repo:octo/demo repo:octo/two label:"good first issue","E-easy" no:assignee created:>=2025-12-28 updated:>=2026-12-21',
  );
});

it('searches by language everywhere except in one repository, and keeps the choice', () => {
  // A language chosen before would otherwise go on filtering, where no control shows it.
  const everywhere = { ...full, scope: 'all' as const };
  expect(issueQuery(everywhere, [], NOW)).toContain(
    'language:Rust language:"Jupyter Notebook"',
  );
  expect(fromIssueParams(toIssueParams(full)).languages).toEqual(
    full.languages,
  );
  // Widening from one repository adds nothing by itself.
  expect(
    issueQuery({ ...everywhere, languages: [], text: '' }, [], NOW),
  ).not.toContain('language:');
});

it('keeps filters in the address and ignores what is not valid', () => {
  expect(fromIssueParams(toIssueParams(full))).toEqual(full);
  expect(fromIssueParams(toIssueParams(NO_ISSUE_FILTERS))).toEqual(
    NO_ISSUE_FILTERS,
  );
  expect(
    fromIssueParams(
      new URLSearchParams(
        'scope=nope&repo=a/b/c&label=a"b&page=9999&state=all&sort=x',
      ),
    ),
  ).toEqual(NO_ISSUE_FILTERS);
  expect(fromIssueParams(new URLSearchParams('repo=a')).repo).toBeNull();
});

it('starts from the person’s experience', () => {
  expect(startingFilters(null).scope).toBe('all');
  expect(startingFilters({ ...EMPTY_PROFILE, level: 'new' }).labels).toEqual([
    'good first issue',
  ]);
});

describe('searchIssues', () => {
  it('leaves out pull requests, duplicates, bot lists, hidden issues and repeats', async () => {
    const same = [1, 2, 3, 4, 5].map((id) => makeIssue(id));
    const pull = makeIssue(9, {
      html_url: 'https://github.com/octo/repo-1/pull/9',
    });
    const other = makeIssue(7, {
      html_url: 'https://github.com/octo/other/issues/7',
    });
    const list = makeIssue(8, {
      html_url: 'https://github.com/octo/bots/issues/8',
      title: 'Dependency Dashboard',
    });
    get.mockResolvedValue(found([...same, same[0], pull, other, list], 120));
    const page = await searchIssues(client, NO_ISSUE_FILTERS, {
      ...options,
      ignored: new Set([1]),
    });
    expect(page.items.map((i) => i.issue.id)).toEqual([2, 3, 4, 7]);
    expect(page).toMatchObject({
      total: 120,
      ignored: 1,
      repeated: 1,
      pages: 3,
      searched: null,
    });
  });

  it('searches many repositories in few requests, and says what it skipped', async () => {
    get.mockResolvedValue(found([]));
    const known = Array.from({ length: 80 }, (_, id) => makeRepository(id));
    const page = await searchIssues(
      client,
      { ...NO_ISSUE_FILTERS, scope: 'saved', page: 4 },
      { ...options, known },
    );
    expect(get).toHaveBeenCalledTimes(3);
    expect(page).toMatchObject({ searched: 72, skipped: 8, pages: 1 });
    expect(get.mock.calls[0]?.[0]).toContain('page=1');
  });

  it('uses what is known about the repository, and keeps GitHub’s orders', async () => {
    const [a, b] = [
      makeIssue(1, { comments: 1 }),
      makeIssue(2, { comments: 9 }),
    ];
    get.mockResolvedValue(found([a, b]));
    const page = await searchIssues(
      client,
      { ...NO_ISSUE_FILTERS, scope: 'saved', sort: 'comments' },
      {
        ...options,
        known: [makeRepository(1, { language: 'Rust' })],
        profile: { ...EMPTY_PROFILE, languages: ['Rust'] },
      },
    );
    expect(page.items.map((i) => i.issue.id)).toEqual([2, 1]);
    expect(page.items[0]?.signals[0]?.reason).toBe(
      'In a project written mainly in Rust',
    );
  });
});

const comment = (login: string, body: string, association = 'NONE') => ({
  event: 'commented',
  created_at: '2026-12-01T00:00:00Z',
  html_url: `https://github.com/octo/repo-1/issues/1#${login}`,
  author_association: association,
  user: { login },
  body,
});
const summarize = (events: Parameters<typeof summarizeHistory>[0]['events']) =>
  summarizeHistory({ events, read: 'all', fetchedAt: 5, stale: false });
const mention = (
  kind: 'pull' | 'issues',
  merged_at: string | null = null,
  state: 'open' | 'closed' = 'open',
  number = 5,
) => ({
  event: 'cross-referenced',
  source: {
    issue: {
      title: 'Fix it',
      html_url: `https://github.com/octo/repo-1/${kind}/${String(number)}`,
      state,
      ...(kind === 'pull' && { pull_request: { merged_at } }),
    },
  },
});

it('tells pull requests, offers and team comments apart', () => {
  const history = summarize([
    { event: 'labeled' },
    comment('ann', 'Can I work on this?'),
    comment('boss', 'Can you send a pull request?', 'MEMBER'),
    comment('bob', 'It works for me'),
    mention('issues'),
    mention('pull'),
    mention('pull', '2026-12-02T00:00:00Z'),
  ]);
  expect(history.pulls).toEqual([
    {
      title: 'Fix it',
      url: 'https://github.com/octo/repo-1/pull/5',
      state: 'merged',
    },
  ]);
  expect(history.offer?.login).toBe('ann');
  expect(history.team?.login).toBe('boss');
});

it.each([
  ["I'd like to work on this", true],
  ['Please assign this to me', true],
  ['I will take this one', true],
  ['I am working on it', true],
  ['Does this work on Linux?', false],
  ['I would like to see this', false],
])('reads "%s" as an offer: %s', (body, offers) => {
  expect(summarize([comment('x', body)]).offer !== null).toBe(offers);
});

it('counts people, puts open pull requests first and reads offers from the team too', () => {
  // sgl-project/sglang, issues 18427 and 19612: nobody assigned, yet work is under way.
  const history = summarize([
    comment('ann', "Hi, I'm willing to take this task."),
    mention('pull', null, 'closed', 1),
    comment('ann', 'can I take it?'),
    mention('pull', null, 'open', 2),
    comment('boss', '> Hey, can I work on this?\n\njust do it.', 'MEMBER'),
  ]);
  expect(history.pulls.map((p) => p.state)).toEqual(['open', 'closed']);
  expect(history).toMatchObject({
    offered: 1,
    offer: { login: 'ann', text: 'can I take it?' },
  });
  expect(
    summarize([comment('boss', "I'll take this one.", 'MEMBER')]).offer?.login,
  ).toBe('boss');
});

describe('activity', () => {
  const target = { owner: 'octo', repo: 'repo-1', number: 1 };
  const page = (part = {}) => ({
    data: [comment('ann', 'Can I grab this?')],
    fetchedAt: Date.parse('2026-12-02T00:00:00Z'),
    stale: null,
    nextPage: null,
    lastPage: null,
    ...part,
  });
  const issue = { updated_at: '2026-12-01T00:00:00Z' };

  it('is without gaps only when everything was read, now', async () => {
    get.mockResolvedValue(page());
    const all = await loadIssueActivity(client, target, options);
    expect(get).toHaveBeenCalledTimes(1);
    expect(all.offer?.login).toBe('ann');
    expect(activityGap(all, issue)).toBeNull();
    expect(activityGap(all, { updated_at: '2026-12-03T00:00:00Z' })).toMatch(
      /changed after/,
    );
    expect(activityGap({ ...all, stale: true }, issue)).toMatch(/saved copy/);
    expect(activityGap({ ...all, read: 'ends' }, issue)).toMatch(/first and/);
  });

  it('keeps what it read when the latest page fails, and says so', async () => {
    get.mockImplementation((path: string) =>
      path.endsWith('page=1')
        ? Promise.resolve(page({ lastPage: 3 }))
        : Promise.reject(new LensError('rate_limited')),
    );
    const activity = await loadIssueActivity(client, target, options);
    expect(activity).toMatchObject({ read: 'start', offered: 1 });
    expect(activityGap(activity, issue)).toMatch(/not the latest/);
  });

  it('fails as a whole when nothing was read', async () => {
    get.mockRejectedValue(new LensError('rate_limited'));
    await expect(
      loadIssueActivity(client, target, options),
    ).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('shows saved evidence in a list without asking GitHub', async () => {
    get.mockResolvedValue(found([makeIssue(1), makeIssue(2)]));
    peek.mockImplementation((path: string) =>
      Promise.resolve(path.includes('/issues/1/') ? page() : null),
    );
    const { items } = await searchIssues(client, NO_ISSUE_FILTERS, options);
    expect(get).toHaveBeenCalledTimes(1);
    expect(items.map((i) => i.activity?.offer?.login ?? null)).toEqual([
      'ann',
      null,
    ]);
  });
});

describe('loadIssue', () => {
  const issue = {
    data: { ...makeIssue(1), body: null },
    fetchedAt: 1,
    stale: null,
  };
  const target = { owner: 'octo', repo: 'repo-1', number: 1 };

  it('reads the first and last page of a long history', async () => {
    get.mockImplementation((path: string) => {
      if (path.endsWith('/issues/1')) return Promise.resolve(issue);
      if (path.includes('/timeline'))
        return Promise.resolve({ data: [], lastPage: 7 });
      return Promise.reject(new LensError('timeout'));
    });
    const brief = await loadIssue(client, target, options);
    expect(brief).toMatchObject({
      repository: null,
      guide: 'unavailable',
      history: { read: 'ends' },
    });
    const paths = get.mock.calls.map(([path]) => path as string);
    expect(paths.filter((p) => p.includes('timeline'))).toEqual([
      expect.stringContaining('page=1'),
      expect.stringContaining('page=7'),
    ]);
  });

  it('does not describe a pull request as an issue', async () => {
    get.mockResolvedValue({
      ...issue,
      data: {
        ...issue.data,
        html_url: 'https://github.com/octo/repo-1/pull/1',
      },
    });
    await expect(loadIssue(client, target, options)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
