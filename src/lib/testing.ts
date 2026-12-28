import type { RepositorySummary } from './github/schemas';

/** A complete repository for unit tests. */
export const makeRepository = (
  id: number,
  part: Partial<RepositorySummary> = {},
): RepositorySummary => ({
  id,
  full_name: `octo/repo-${String(id)}`,
  description: null,
  html_url: `https://github.com/octo/repo-${String(id)}`,
  owner: {
    login: 'octo',
    avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
  },
  language: null,
  license: null,
  topics: [],
  stargazers_count: 10,
  forks_count: 1,
  open_issues_count: 2,
  archived: false,
  pushed_at: '2026-11-01T00:00:00Z',
  ...part,
});
