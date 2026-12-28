import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LensError } from '../errors';
import { EMPTY_PROFILE } from '../library';
import { makeIssue, makeRepository } from '../testing';
import type { GitHubClient } from './client';
import {
  fromIssueParams,
  issueQuery,
  loadIssue,
  NO_ISSUE_FILTERS,
  searchIssues,
  startingFilters,
  summarizeHistory,
  toIssueParams,
  type IssueFilters,
} from './issues';

const NOW = Date.parse('2026-12-28T00:00:00Z');
const get = vi.fn();
const client = { get } as unknown as GitHubClient;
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
    'crash is:issue is:closed is:public archived:false repo:octo/demo repo:octo/two language:Rust language:"Jupyter Notebook" label:"good first issue","E-easy" no:assignee created:>=2025-12-28 updated:>=2026-12-21',
  );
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
  it('leaves out pull requests, duplicates, hidden issues and repeats', async () => {
    const same = [1, 2, 3, 4, 5].map((id) => makeIssue(id));
    const pull = makeIssue(9, {
      html_url: 'https://github.com/octo/repo-1/pull/9',
    });
    const other = makeIssue(7, {
      html_url: 'https://github.com/octo/other/issues/7',
    });
    get.mockResolvedValue(found([...same, same[0], pull, other], 120));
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
const mention = (kind: 'pull' | 'issues', merged_at: string | null = null) => ({
  event: 'cross-referenced',
  source: {
    issue: {
      title: 'Fix it',
      html_url: `https://github.com/octo/repo-1/${kind}/5`,
      state: 'open' as const,
      ...(kind === 'pull' && { pull_request: { merged_at } }),
    },
  },
});

it('tells pull requests, offers and team comments apart', () => {
  const history = summarizeHistory([
    { event: 'labeled' },
    comment('ann', 'Can I work on this?'),
    comment('boss', 'Can I work with you on it?', 'MEMBER'),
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
  expect(summarizeHistory([comment('x', body)]).offer !== null).toBe(offers);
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
      history: { complete: false },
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
