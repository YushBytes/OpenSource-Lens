import { beforeEach, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { LensError } from '../errors';
import type { GitHubClient } from './client';
import {
  kindOf,
  latestVerdicts,
  linkedIssues,
  loadReview,
  readPatch,
  reviewQuestions,
  summarizeChecks,
} from './review';
import { ChangedFiles } from './schemas';

const SHA = 'ab'.repeat(20);
const get = vi.fn();
const getPages = vi.fn();
const client = { get, getPages } as unknown as GitHubClient;
const options = { signal: new AbortController().signal, force: false };
const target = { owner: 'octo', repo: 'demo', number: 30 };
const pull = {
  number: 30,
  title: 'Fix the crash',
  body: 'Fixes #11',
  html_url: 'https://github.com/octo/demo/pull/30',
  user: { login: 'author' },
  head: { ref: 'fix', sha: SHA },
  commits: 1,
  additions: 2,
  deletions: 1,
  changed_files: 2,
};
const file = (filename: string, patch: string | null, more = {}) => ({
  filename,
  previous_filename: null,
  status: 'modified',
  additions: 1,
  deletions: 1,
  patch,
  ...more,
});
const PATCH = '@@ -1,2 +1,2 @@ start\n same\n-old\n+new';

beforeEach(() => {
  get.mockReset();
  getPages.mockReset();
});

it('numbers the lines of a patch', () => {
  expect(
    readPatch(
      '@@ -5,3 +7,2 @@ f()\n a\n-b\n+--- c\n\\ No newline at end of file\n@@ -20 +30 @@\n+z',
    ).map((l) => [l.kind, l.before, l.after, l.text]),
  ).toEqual([
    ['note', null, null, '@@ -5,3 +7,2 @@ f()'],
    ['same', 5, 7, 'a'],
    ['removed', 6, null, 'b'],
    ['added', null, 8, '--- c'],
    ['note', null, null, ' No newline at end of file'],
    ['note', null, null, '@@ -20 +30 @@'],
    ['added', null, 30, 'z'],
  ]);
});

it('cuts long patches at a line, and again to the same text', () => {
  const long = '@@ -0,0 +1,3000 @@\n' + '+line\n'.repeat(3000);
  const once = v.parse(ChangedFiles, [file('a.ts', long)]);
  const patch = once[0]?.patch ?? '';
  expect(patch.length).toBeLessThanOrEqual(12_000);
  expect(patch.endsWith('+line')).toBe(true);
  expect(v.parse(ChangedFiles, once)).toEqual(once);
});

it.each([
  ['src/app.ts', 'code'],
  ['src/latest.ts', 'code'],
  ['src/contest/run.py', 'code'],
  ['src/app.test.ts', 'tests'],
  ['tests/helpers.py', 'tests'],
  ['pkg/server_test.go', 'tests'],
  ['package.json', 'dependencies'],
  ['package-lock.json', 'generated'],
  ['web/dist/app.js', 'generated'],
  ['.github/workflows/ci.yml', 'automation'],
  ['docs/guide.md', 'docs'],
  ['README', 'docs'],
  ['docs/logo.png', 'media'],
])('tells what %s is for', (path, kind) => {
  expect(kindOf(path)).toBe(kind);
});

it('finds the issues that merging closes', () => {
  expect(
    linkedIssues(
      'Fixes #11, closes: octo/other#2. Resolves https://github.com/octo/demo/issues/3\nSee #4. <!-- Fixes #5 -->fixes #11 prefixes #6',
      'octo/demo',
    ),
  ).toEqual([
    { name: '#11', url: 'https://github.com/octo/demo/issues/11' },
    { name: 'octo/other#2', url: 'https://github.com/octo/other/issues/2' },
    { name: '#3', url: 'https://github.com/octo/demo/issues/3' },
  ]);
});

it('counts checks only when both kinds are known', () => {
  const run = (name: string, status: string, conclusion: string | null) => ({
    name,
    status,
    conclusion,
    html_url: 'javascript:alert(1)',
  });
  const runs = {
    total_count: 4,
    check_runs: [
      run('a', 'completed', 'success'),
      run('b', 'in_progress', null),
      run('c', 'completed', 'timed_out'),
      run('d', 'completed', 'skipped'),
    ],
  };
  const none = { total_count: 0, statuses: [] };
  expect(summarizeChecks(runs, null)).toBe('unavailable');
  expect(summarizeChecks({ total_count: 0, check_runs: [] }, none)).toBe(
    'none',
  );
  expect(
    summarizeChecks(runs, {
      total_count: 1,
      statuses: [{ context: 'e', state: 'error', target_url: null }],
    }),
  ).toEqual({
    total: 5,
    list: [
      { name: 'c', result: 'failed', url: null },
      { name: 'e', result: 'failed', url: null },
      { name: 'b', result: 'waiting', url: null },
      { name: 'a', result: 'passed', url: null },
      { name: 'd', result: 'skipped', url: null },
    ],
  });
});

it('keeps the standing opinion of each reviewer', () => {
  const review = (login: string, state: string, commit = SHA, team = true) => ({
    user: { login, type: 'User' },
    state,
    html_url: 'https://github.com/octo/demo/pull/30#x',
    author_association: team ? 'MEMBER' : 'NONE',
    commit_id: commit,
    submitted_at: null,
  });
  const verdicts = latestVerdicts(
    [
      review('a', 'CHANGES_REQUESTED', 'old'),
      review('a', 'APPROVED', 'old'),
      review('a', 'COMMENTED'),
      review('b', 'COMMENTED', SHA, false),
      review('author', 'COMMENTED'),
      review('c', 'PENDING'),
    ],
    pull as never,
  );
  expect(
    Array.isArray(verdicts) &&
      verdicts.map((r) => [r.login, r.state, r.from, r.current]),
  ).toEqual([
    ['a', 'approved', 'team', false],
    ['b', 'commented', 'outside', true],
  ]);
  expect(latestVerdicts([], pull as never)).toBe('none');
});

function answer(files: unknown, changed = 2) {
  get.mockImplementation((path: string) =>
    path.endsWith('/pulls/30')
      ? Promise.resolve({
          data: { ...pull, changed_files: changed },
          fetchedAt: 5,
          stale: null,
        })
      : Promise.reject(new LensError('not_found')),
  );
  getPages.mockImplementation((path: string) =>
    path.includes('/files') && files
      ? Promise.resolve({ items: files, complete: true })
      : Promise.reject(new LensError('timeout')),
  );
}

it('says what is missing, and asks questions instead of judging', async () => {
  answer(
    [
      file('src/a.ts', PATCH),
      file('logo.png', null, { additions: 0, deletions: 0 }),
      file('src/huge.ts', null, { additions: 9000 }),
      file('package-lock.json', PATCH),
    ],
    400,
  );
  const review = await loadReview(client, target, options);
  expect(review.checks).toBe('unavailable');
  expect(review.verdicts).toBe('unavailable');
  expect(review.sources.map((s) => s.title)).toEqual([
    'Description',
    'src/a.ts',
  ]);
  expect(review.omitted).toEqual(['399 changed files are left out']);
  const [code, logo, huge] = review.files as Exclude<
    typeof review.files,
    string
  >;
  expect([code?.complete, logo?.complete, huge?.complete]).toEqual([
    true,
    true,
    false,
  ]);
  expect(code?.url).toMatch(/\/pull\/30\/files#diff-[0-9a-f]{64}$/);
  const known = reviewQuestions(review)
    .map((q) => q.known)
    .join(' ');
  expect(known).toContain('It closes #11.');
  expect(known).toContain('No changed file looks like a test');
  expect(known).toContain('Only 4 files of 400 were looked at.');
  expect(known).toContain('1 file cannot be shown completely.');
});

it('still describes a pull request whose files cannot be read', async () => {
  answer(null);
  const review = await loadReview(client, target, options);
  expect(review.files).toBe('unavailable');
  expect(review.omitted).toEqual(['Changed files: not available']);
  expect(reviewQuestions(review)).toHaveLength(2);
});
