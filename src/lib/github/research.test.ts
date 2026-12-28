import { beforeEach, expect, it, vi } from 'vitest';
import { LensError } from '../errors';
import { makeRepository } from '../testing';
import type { GitHubClient } from './client';
import { locate, research, summarizePulls, textOf } from './research';

const answers = new Map<string, unknown>();
const get = vi.fn((path: string) => {
  for (const [part, data] of answers) {
    if (!path.includes(part)) continue;
    if (data instanceof LensError) return Promise.reject(data);
    return Promise.resolve({ data, fetchedAt: 1, stale: null, lastPage: null });
  }
  return Promise.reject(new LensError('not_found'));
});
const client = { get } as unknown as GitHubClient;
const options = { signal: new AbortController().signal, force: false };
const file = (path: string, text: string) => ({
  path,
  html_url: `https://github.com/octo/repo-1/blob/main/${path}`,
  size: text.length,
  encoding: 'base64',
  content: btoa(text),
});

beforeEach(() => {
  answers.clear();
  get.mockClear();
});

const repository = {
  ...makeRepository(1),
  has_issues: true,
  fork: false,
  created_at: '2020-01-01T00:00:00Z',
};
const main = () => {
  answers.set('/languages', { Go: 1 });
  answers.set('/community/profile', {
    files: {
      contributing: {
        html_url: 'https://github.com/octo/.github/blob/main/CONTRIBUTING.md',
      },
    },
  });
};

it('tells what is missing apart from what GitHub did not answer', async () => {
  main();
  answers.set('/releases', new LensError('timeout'));
  answers.set('contents/CONTRIBUTING.md', file('CONTRIBUTING.md', 'Hi'));
  answers.set('contents/.github', new LensError('not_found'));
  answers.set('/readme', new LensError('not_found'));
  answers.set('/pulls', []);
  answers.set('stats', new LensError('invalid_response'));
  answers.set('search/issues', { total_count: 0, items: [] });
  answers.set('repos/octo', repository);
  const result = await research(client, 'octo/repo-1', options);
  expect(result).toMatchObject({
    readme: 'none',
    setup: 'none',
    releases: 'unavailable',
    weeks: 'unavailable',
    pulls: { closed: 0, medianHours: null },
    starters: { total: 0 },
    renamedFrom: null,
  });
  // The guide lives in the organization's own repository.
  expect(get.mock.calls.map(([path]) => path)).toContain(
    'repos/octo/.github/contents/CONTRIBUTING.md',
  );
});

it('asks under the new name after a rename, and does not search disabled issues', async () => {
  for (const part of ['languages', 'community', 'readme', 'releases'])
    answers.set(part, new LensError('not_found'));
  for (const part of ['stats', 'pulls', 'contents'])
    answers.set(part, new LensError('not_found'));
  answers.set('repos/', { ...repository, has_issues: false });
  const result = await research(client, 'octo/before', options);
  expect(result.renamedFrom).toBe('octo/before');
  expect(result.starters).toBe('none');
  const paths = get.mock.calls.map(([path]) => path);
  expect(paths).toContain('repos/octo/repo-1/readme');
  expect(paths.some((path) => path.startsWith('search/'))).toBe(false);
});

it('stops when the session ends or the repository is missing', async () => {
  main();
  answers.set('/readme', new LensError('session_expired'));
  answers.set('/pulls', []);
  answers.set('/releases', []);
  answers.set('repos/', repository);
  await expect(research(client, 'octo/repo-1', options)).rejects.toMatchObject({
    code: 'session_expired',
  });
  answers.clear();
  get.mockClear();
  await expect(research(client, 'octo/gone', options)).rejects.toMatchObject({
    code: 'not_found',
  });
  expect(get).toHaveBeenCalledTimes(4);
});

it('summarizes closed pull requests', () => {
  const pull = (
    hours: number | null,
    author_association: string,
    type = 'User',
  ) => ({
    number: 1,
    created_at: '2026-01-01T00:00:00Z',
    closed_at: '2026-01-05T00:00:00Z',
    merged_at:
      hours === null
        ? null
        : new Date(Date.UTC(2026, 0, 1, hours)).toISOString(),
    author_association,
    user: { type },
  });
  expect(
    summarizePulls([
      pull(2, 'MEMBER'),
      pull(10, 'CONTRIBUTOR'),
      pull(null, 'NONE'),
      pull(4, 'NONE', 'Bot'),
    ]),
  ).toEqual({
    closed: 4,
    merged: 3,
    outside: { closed: 2, merged: 1 },
    medianHours: 4,
    since: '2026-01-05T00:00:00Z',
  });
  expect(summarizePulls([pull(2, 'NONE'), pull(4, 'NONE')]).medianHours).toBe(
    3,
  );
});

it('reads files as UTF-8 and leaves out what GitHub did not send', () => {
  const content = btoa(String.fromCharCode(0xc3, 0xa9));
  expect(textOf({ ...file('a', ''), content })).toBe('é');
  expect(textOf({ ...file('a', ''), encoding: 'none' })).toBeNull();
  expect(textOf({ ...file('a', ''), content: '%' })).toBeNull();
});

it('only turns addresses of files on GitHub into requests', () => {
  expect(locate('https://github.com/a/b/blob/main/docs/C.md')).toBe(
    'repos/a/b/contents/docs/C.md',
  );
  for (const bad of [
    null,
    'https://evil.example/a/b/blob/main/C.md',
    'https://github.com/a/b/blob/main/C.md?x=1',
    'https://github.com/a/b/tree/main',
  ])
    expect(locate(bad)).toBeNull();
});
