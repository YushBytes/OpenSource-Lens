import { expect, it } from 'vitest';
import type { IssueSummary } from './github/schemas';
import { EMPTY_PROFILE } from './library';
import {
  askedOfIssues,
  difficultyLabel,
  helpLabels,
  issueSignals,
  rankIssues,
  type IssueCandidate,
} from './match';
import { makeIssue, makeRepository } from './testing';

const NOW = Date.parse('2026-12-01T00:00:00Z');
const profile = { ...EMPTY_PROFILE, languages: ['Rust'], topics: ['cli'] };
const candidate = (
  id: number,
  issue: Partial<IssueSummary> = {},
  part: Partial<IssueCandidate> = {},
): IssueCandidate => ({
  issue: makeIssue(id, issue),
  repository: 'octo/repo-1',
  details: null,
  languages: [],
  ...part,
});

it('counts only what GitHub’s data proves', () => {
  const kinds = (c: IssueCandidate) =>
    issueSignals(c, profile, NOW).map((s) => s.kind);
  expect(
    kinds(
      candidate(1, {
        labels: ['good first issue'],
        updated_at: '2026-11-20T00:00:00Z',
      }),
    ),
  ).toEqual(['opportunity', 'free', 'quiet', 'activity']);
  expect(
    kinds(
      candidate(
        1,
        { assignees: [{ login: 'a' }], comments: 1 },
        { details: makeRepository(1, { language: 'Rust', topics: ['cli'] }) },
      ),
    ),
  ).toEqual(['language', 'interest']);
  // A search for one of several languages proves the match only when all of them are wanted.
  expect(kinds(candidate(1, {}, { languages: ['rust'] }))).toContain(
    'language',
  );
  expect(kinds(candidate(1, {}, { languages: ['Rust', 'Go'] }))).not.toContain(
    'language',
  );
  expect(kinds(candidate(1, { state: 'closed' }))).toEqual([]);
});

it('finds interests as whole words of the title or labels', () => {
  const about = (title: string, topics: string[]) =>
    issueSignals(candidate(1, { title }), { ...profile, topics }, NOW).some(
      (s) => s.kind === 'interest',
    );
  expect(about('The CLI crashes', ['cli'])).toBe(true);
  expect(about('The client crashes', ['cli'])).toBe(false);
  expect(about('Add machine learning docs', ['machine-learning'])).toBe(true);
});

it('ranks by kinds of match, then interests, then latest update, then ID', () => {
  const later = '2026-11-25T00:00:00Z';
  const candidates = [
    candidate(4),
    candidate(3),
    candidate(2, { title: 'cli', labels: ['help wanted'], updated_at: later }),
    candidate(1, { labels: ['help wanted'], updated_at: later }),
  ];
  const order = (list: IssueCandidate[]) =>
    rankIssues(list, profile, NOW).map((m) => m.issue.id);
  expect(order(candidates)).toEqual([2, 1, 3, 4]);
  expect(order([...candidates].reverse())).toEqual([2, 1, 3, 4]);
});

it('puts an issue nobody has commented on before a discussed one', () => {
  // A comment also counts as an update, so the latest update alone favors issues in discussion.
  const labels = ['good first issue'];
  const discussed = candidate(1, {
    title: 'A large feature',
    labels,
    comments: 11,
    updated_at: '2026-11-30T00:00:00Z',
  });
  const quiet = candidate(2, { labels, updated_at: '2026-11-20T00:00:00Z' });
  const [first, second] = rankIssues([discussed, quiet], null, NOW);
  expect(first?.issue.id).toBe(2);
  expect(first?.signals.map((s) => s.reason)).toContain('No comments yet');
  expect(second?.signals.map((s) => s.kind)).not.toContain('quiet');
});

it('reads difficulty and requests for help only from labels', () => {
  expect(
    helpLabels(['bug', 'E-help-wanted', 'Good First Issue :tada:']),
  ).toEqual(['E-help-wanted', 'Good First Issue :tada:']);
  expect(difficultyLabel(['bug', 'E-easy'])).toBe('E-easy');
  expect(difficultyLabel(['Difficulty: Hard'])).toBe('Difficulty: Hard');
  expect(difficultyLabel(['E-medium'])).toBe('E-medium');
  expect(difficultyLabel(['bug', 'hardware', 'priority:medium'])).toBeNull();
});

it('does not ask for what was never chosen', () => {
  expect(askedOfIssues(null)).toEqual([
    'opportunity',
    'free',
    'quiet',
    'activity',
  ]);
  expect(askedOfIssues(profile)).toHaveLength(6);
});
