import { beforeEach, expect, it, vi } from 'vitest';
import { LensError } from '../errors';
import { EMPTY_PROFILE } from '../library';
import { makeRepository } from '../testing';
import type { GitHubClient } from './client';
import { recommend, suggestProfile } from './discover';

const get = vi.fn();
const client = { get } as unknown as GitHubClient;
const options = { signal: new AbortController().signal, force: false };
const found = (...ids: number[]) => ({
  data: {
    total_count: ids.length,
    incomplete_results: false,
    items: ids.map((id) => makeRepository(id)),
  },
  fetchedAt: 5,
  stale: null,
});
const profile = { ...EMPTY_PROFILE, topics: ['cli'], languages: ['Go'] };

beforeEach(() => {
  get.mockReset();
});

it('uses the searches that worked and reports the others', async () => {
  get
    .mockResolvedValueOnce(found(1, 2))
    .mockRejectedValueOnce(new LensError('timeout'))
    .mockResolvedValue(found(2, 3));
  const result = await recommend(client, profile, 4, options);
  expect(result).toMatchObject({ compared: 3, failedSearches: 1, searches: 4 });
});

it('fails when every search fails, and when the session ends', async () => {
  get.mockRejectedValue(new LensError('search_limited'));
  await expect(recommend(client, profile, 4, options)).rejects.toMatchObject({
    code: 'search_limited',
  });
  get.mockReset();
  get
    .mockResolvedValueOnce(found(1))
    .mockRejectedValue(new LensError('session_expired'));
  await expect(recommend(client, profile, 4, options)).rejects.toMatchObject({
    code: 'session_expired',
  });
});

it('suggests the most used languages and topics, without forks', async () => {
  const own = (language: string | null, topics: string[], fork = false) => ({
    language,
    topics,
    fork,
  });
  get.mockResolvedValue({
    data: [
      own('Go', ['cli']),
      own('Rust', ['cli', 'wasm']),
      own('Rust', []),
      own('PHP', ['cms'], true),
      own(null, []),
    ],
  });
  expect(await suggestProfile(client, 'octocat', options)).toEqual({
    languages: ['Rust', 'Go'],
    topics: ['cli', 'wasm'],
    repositories: 4,
  });
});
