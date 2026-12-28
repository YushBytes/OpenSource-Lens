import { describe, expect, it } from 'vitest';
import { EMPTY_PROFILE, type Profile } from './library';
import {
  askedFor,
  hasPreferences,
  planSearches,
  rank,
  type Candidate,
} from './recommend';
import { makeRepository } from './testing';

const now = Date.parse('2026-12-28T12:00:00Z');
const profile = (part: Partial<Profile>): Profile => ({
  ...EMPTY_PROFILE,
  ...part,
});
const candidate = (
  id: number,
  part: Parameters<typeof makeRepository>[1] = {},
  labels: Partial<Candidate> = {},
): Candidate => ({
  repository: makeRepository(id, part),
  goodFirstIssues: true,
  helpWanted: false,
  ...labels,
});
const order = (candidates: Candidate[], who: Profile) =>
  rank(candidates, who, now).map(({ repository }) => repository.id);

describe('rank', () => {
  const who = profile({
    languages: ['Rust'],
    topics: ['cli', 'database'],
    categories: ['web'],
  });

  it('puts repositories that meet more of the request first', () => {
    expect(
      order(
        [
          candidate(1),
          candidate(2, { language: 'Rust' }),
          candidate(3, { language: 'Rust', topics: ['cli', 'frontend'] }),
          candidate(4, { language: 'Rust', topics: ['cli'] }),
        ],
        who,
      ),
    ).toEqual([3, 4, 2, 1]);
  });

  it('never lets stars change the order', () => {
    const make = (first: number, second: number) => [
      candidate(1, { language: 'Rust', stargazers_count: first }),
      candidate(2, { stargazers_count: second }),
      candidate(3, { stargazers_count: first * second }),
    ];
    expect(order(make(1, 900_000), who)).toEqual(order(make(900_000, 1), who));
  });

  it('breaks ties by interests, labels, latest push, then ID', () => {
    const push = '2026-12-01T00:00:00Z';
    expect(
      order(
        [
          candidate(5, { pushed_at: null }),
          candidate(4),
          candidate(3),
          candidate(2, { pushed_at: push }),
          candidate(1, {}, { helpWanted: true }),
          candidate(7, { topics: ['cli'] }),
          candidate(6, { topics: ['cli', 'database'] }),
        ],
        who,
      ),
    ).toEqual([6, 7, 1, 2, 3, 4, 5]);
  });

  it('gives the same answer whatever order GitHub used', () => {
    const items = [1, 2, 3, 4, 5, 6].map((id) =>
      candidate(id, {
        language: id % 2 ? 'Rust' : 'Go',
        topics: id % 3 ? ['cli'] : [],
      }),
    );
    expect(order([...items].reverse(), who)).toEqual(order(items, who));
  });

  it('merges what separate searches proved about one repository', () => {
    const [only, ...rest] = rank(
      [
        candidate(1),
        candidate(1, {}, { goodFirstIssues: false, helpWanted: true }),
      ],
      who,
      now,
    );
    expect(rest).toEqual([]);
    expect(only?.signals).toEqual([
      {
        kind: 'opportunity',
        reason: 'Has open good first issues and help wanted issues',
      },
    ]);
  });

  it('gives a reason only for what the data shows', () => {
    const [item] = rank(
      [
        candidate(
          1,
          { language: 'rust', topics: ['cli'], pushed_at: null },
          { goodFirstIssues: false },
        ),
      ],
      who,
      now,
    );
    expect(item?.signals.map(({ reason }) => reason)).toEqual([
      'Mainly written in rust',
      'About cli',
    ]);
    const missing = candidate(2, { pushed_at: null });
    missing.goodFirstIssues = false;
    expect(rank([missing], who, now)[0]?.signals).toEqual([]);
  });

  it('ranks the same repositories differently for different people', () => {
    const items = [
      candidate(1, { language: 'Python', topics: ['machine-learning'] }),
      candidate(2, { language: 'TypeScript', topics: ['frontend', 'react'] }),
      candidate(3, { language: 'Go', topics: ['kubernetes'] }),
    ];
    const first = (part: Partial<Profile>) => order(items, profile(part))[0];
    expect(first({ languages: ['Python'], categories: ['ai'] })).toBe(1);
    expect(first({ topics: ['react'], categories: ['web'] })).toBe(2);
    expect(first({ categories: ['infrastructure'] })).toBe(3);
  });
});

describe('planSearches', () => {
  const plan = (part: Partial<Profile>, limit = 4) =>
    planSearches(profile(part), limit, now);

  it('stays within the number of searches allowed', () => {
    const topics = Array.from({ length: 15 }, (_, i) => `topic-${String(i)}`);
    const languages = ['C', 'Go', 'Rust'];
    expect(plan({ topics, languages })).toHaveLength(4);
    expect(plan({ topics, languages }, 8)).toHaveLength(8);
  });

  it('asks each search only once', () => {
    const queries = plan(
      { languages: ['Go'], topics: ['cli'], categories: ['tools', 'web'] },
      8,
    ).map(({ query }) => query);
    expect(new Set(queries).size).toBe(queries.length);
  });

  it('matches the kind of issue to the experience level', () => {
    const labels = (level: Profile['level'], goals: Profile['goals'] = []) => {
      const searches = plan({ languages: ['Go'], level, goals });
      return [
        searches.some((s) => s.goodFirstIssues),
        searches.some((s) => s.helpWanted),
      ];
    };
    expect(labels('new')).toEqual([true, false]);
    expect(labels('some')).toEqual([true, true]);
    expect(labels('experienced')).toEqual([false, true]);
    expect(labels('experienced', ['first'])).toEqual([true, true]);
  });

  it('applies goals and always leaves out private and archived projects', () => {
    const [search] = plan({
      languages: ['Jupyter Notebook'],
      goals: ['small', 'active'],
    });
    expect(search?.query).toBe(
      'language:"Jupyter Notebook" pushed:>=2026-12-21 stars:10..1000 is:public archived:false good-first-issues:>=1',
    );
  });
});

it('counts only what the person asked for', () => {
  expect(askedFor(profile({ languages: ['Go'] }))).toEqual([
    'language',
    'opportunity',
    'activity',
  ]);
  expect(hasPreferences(profile({ goals: ['first'] }))).toBe(false);
  expect(hasPreferences(null)).toBe(false);
});
