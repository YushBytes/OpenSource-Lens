import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { LensError } from '../errors';
import {
  activityQuery,
  buckets,
  coveredSince,
  loadActivity,
  Login,
  periodRange,
  progress,
  toCsv,
  toJson,
  type ActivityReport,
} from './activity';
import type { GitHubClient } from './client';

const get = vi.fn();
const client = { get } as unknown as GitHubClient;
const options = {
  signal: new AbortController().signal,
  force: false,
  maxPages: 2,
};
const NOW = new Date(2026, 11, 28, 15).getTime();

let next = 1;
const item = (repository: string, part: object = {}) => {
  const id = next++;
  return {
    id,
    title: `Work ${String(id)}`,
    html_url: `https://github.com/${repository}/pull/${String(id)}`,
    state: 'open',
    draft: false,
    created_at: '2026-12-10T10:00:00Z',
    pull_request: { merged_at: null },
    ...part,
  };
};

/** Answers each kind of search from a list, 100 at a time, like GitHub does. */
function answer(
  work: { pull?: unknown[]; issue?: unknown[]; review?: unknown[] },
  repositories: unknown[] = [],
) {
  get.mockImplementation((path: string) => {
    const params = new URLSearchParams(path.split('?')[1]);
    const reply = (data: unknown) =>
      Promise.resolve({ data, fetchedAt: 5, stale: null });
    if (path.startsWith('users/')) {
      return reply({
        login: 'Octocat',
        name: null,
        created_at: '2020-01-01T00:00:00Z',
      });
    }
    if (path.startsWith('search/repositories'))
      return reply({ items: repositories });
    const q = params.get('q') ?? '';
    const kind = q.includes('is:issue')
      ? 'issue'
      : q.includes('reviewed-by')
        ? 'review'
        : 'pull';
    const all = work[kind];
    if (!all) return Promise.reject(new LensError('search_limited', 9));
    const page = Number(params.get('page'));
    return reply({
      total_count: all.length,
      incomplete_results: false,
      items: all.slice((page - 1) * 100, page * 100),
    });
  });
}
const load = (period = '12m') =>
  loadActivity(client, { login: 'octocat', period }, options);

beforeEach(() => {
  get.mockReset();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  return () => {
    vi.useRealTimers();
  };
});

describe('periods', () => {
  it('uses whole days in local time', () => {
    const start = (period: string) => periodRange(period, NOW).from;
    expect(start('30d')).toEqual(new Date(2026, 10, 29));
    expect(start('90d')).toEqual(new Date(2026, 9, 0));
    expect(start('12m')).toEqual(new Date(2025, 11, 28));
    expect(periodRange('2026', NOW)).toEqual({
      from: new Date(2026, 0, 1),
      to: null,
    });
    expect(periodRange('2025', NOW).to).toEqual(
      new Date(2025, 11, 31, 23, 59, 59),
    );
  });

  it('puts work on either side of midnight in the right month', () => {
    const report = {
      period: '2025',
      from: new Date(2025, 0, 1).toISOString(),
      to: new Date(2025, 11, 31, 23, 59, 59).toISOString(),
    } as ActivityReport;
    const at = (date: Date) => ({ at: date.toISOString() }) as never;
    const { unit, buckets: months } = buckets(
      report,
      [
        at(new Date(2025, 0, 31, 23, 59, 59)),
        at(new Date(2025, 1, 1)),
        at(new Date(2025, 11, 31, 23, 59, 59)),
      ],
      NOW,
    );
    expect(unit).toBe('month');
    expect(months.map((m) => m.count)).toEqual([
      1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
    ]);
  });
});

it('asks only about public work, and never about anything but the login', () => {
  const range = {
    from: new Date('2026-01-01T00:00:00Z'),
    to: new Date('2026-02-01T00:00:00Z'),
  };
  expect(activityQuery('review', 'octocat', range)).toBe(
    'is:pr reviewed-by:octocat -author:octocat is:public created:2026-01-01T00:00:00Z..2026-02-01T00:00:00Z',
  );
  expect(activityQuery('pull', 'a', { ...range, to: null })).toBe(
    'is:pr author:a is:public created:>=2026-01-01T00:00:00Z',
  );
  for (const login of ['a b', 'a:b', '-a', '', 'a"', 'x'.repeat(40)])
    expect(v.safeParse(Login, login).success, login).toBe(false);
});

describe('loadActivity', () => {
  it('tells merged, closed, draft and open work and kinds of repositories apart', async () => {
    const same = item('octocat/mine');
    answer(
      {
        pull: [
          same,
          same,
          item('octocat/copy', {
            state: 'closed',
            pull_request: { merged_at: '2026-12-11T00:00:00Z' },
          }),
          item('acme/tool', { draft: true }),
          item('acme/tool', { state: 'closed' }),
        ],
        issue: [item('octocat/unknown', { pull_request: undefined })],
        review: [],
      },
      [
        {
          id: 1,
          full_name: 'octocat/mine',
          fork: false,
          language: 'Go',
          topics: [],
        },
        {
          id: 2,
          full_name: 'Octocat/Copy',
          fork: true,
          language: null,
          topics: [],
        },
      ],
    );
    const report = await load();
    expect(report.login).toBe('Octocat');
    const pulls = report.work.pull;
    if (pulls === 'unavailable') throw new Error();
    expect(pulls.items.map((i) => i.state).sort()).toEqual([
      'closed',
      'draft',
      'merged',
      'open',
    ]);
    expect(
      report.repositories.map((r) => [r.name, r.relation, r.id, r.counts.pull]),
    ).toEqual([
      ['acme/tool', 'other', null, 2],
      ['octocat/copy', 'fork', 2, 1],
      ['octocat/mine', 'own', 1, 1],
      ['octocat/unknown', null, null, 0],
    ]);
  });

  it('says how much it loaded, and does not guess the rest', async () => {
    answer({
      pull: Array.from({ length: 250 }, () => item('a/b')),
      issue: [],
    });
    const report = await load();
    expect(report.work.pull).toMatchObject({ total: 250, complete: false });
    expect(report.work.review).toBe('unavailable');
    expect(coveredSince(report, 'issue')).toBe(report.from);
    expect(coveredSince(report, 'review')).toBeNull();
    expect(coveredSince(report, 'pull')).toBe('2026-12-10T10:00:00Z');
    expect(JSON.parse(toJson(report))).toMatchObject({
      coverage: {
        pull: { onGitHub: 250, included: 200 },
        review: 'unavailable',
      },
    });
  });

  it('explains a failure of everything, and accepts an account without work', async () => {
    answer({});
    await expect(load()).rejects.toMatchObject({ code: 'search_limited' });
    answer({ pull: [], issue: [], review: [] });
    expect((await load()).repositories).toEqual([]);
  });
});

it('measures goals only over time that was loaded completely', async () => {
  answer({
    pull: [
      item('a/b', { pull_request: { merged_at: '2026-12-11T00:00:00Z' } }),
      item('c/d'),
      item('octocat/x', { created_at: '2026-11-01T00:00:00Z' }),
    ],
    issue: [item('a/b')],
    review: [],
  });
  const report = await load('90d');
  const since = '2026-12-01';
  expect(progress({ kind: 'pulls', since }, report)).toBe(2);
  expect(progress({ kind: 'merged', since }, report)).toBe(1);
  expect(progress({ kind: 'repositories', since }, report)).toBe(2);
  expect(progress({ kind: 'reviews', since }, report)).toBe(0);
  expect(progress({ kind: 'pulls', since: '2026-01-01' }, report)).toBeNull();
  report.work.pull = 'unavailable';
  expect(progress({ kind: 'pulls', since }, report)).toBeNull();
});

it('exports a table that no spreadsheet runs as a formula', async () => {
  answer({
    pull: [item('a/b', { title: '=HYPERLINK("https://evil.example")' })],
    issue: [],
    review: [],
  });
  const [, row] = toCsv(await load()).split('\r\n');
  expect(row).toContain(`"'=HYPERLINK(""https://evil.example"")"`);
});
