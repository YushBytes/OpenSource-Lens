import { expect, it } from 'vitest';
import type {
  Activity,
  ActivityReport,
  ActivityRepository,
  Kind,
} from './github/activity';
import { EMPTY_PROFILE } from './library';
import {
  evidenceOf,
  nextSteps,
  portfolioSources,
  SECTIONS,
  toMarkdown,
  type SectionKey,
} from './portfolio';

let next = 1;
const item = (repository: string, part: Partial<Activity> = {}): Activity => {
  const id = next++;
  return {
    id,
    kind: 'pull',
    title: `Work ${String(id)}`,
    url: `https://github.com/${repository}/pull/${String(id)}`,
    repository,
    state: 'merged',
    at: '2026-06-10T10:00:00Z',
    ...part,
  };
};
const repo = (
  name: string,
  part: Partial<ActivityRepository> = {},
): ActivityRepository => ({
  id: 1,
  name,
  relation: 'other',
  language: 'Python',
  topics: [],
  counts: { pull: 1, issue: 0, review: 0 },
  ...part,
});
const loaded = (items: Activity[], total = items.length) => ({
  items,
  total,
  complete: items.length >= total,
});
const report = (
  work: Partial<ActivityReport['work']>,
  repositories: ActivityRepository[] = [],
): ActivityReport => ({
  login: 'octocat',
  name: null,
  joined: '2020-01-01T00:00:00Z',
  period: '12m',
  from: new Date(2026, 0, 1).toISOString(),
  to: null,
  work: { pull: loaded([]), issue: loaded([]), review: loaded([]), ...work },
  repositories,
  fetchedAt: new Date(2026, 11, 28, 12).getTime(),
  stale: null,
});
const ALL = Object.keys(SECTIONS) as SectionKey[];

it('separates work for others from own work', () => {
  const evidence = evidenceOf(
    report(
      {
        pull: loaded([
          item('a/lib', { at: '2026-09-01T10:00:00Z' }),
          item('octocat/own'),
          item('b/unknown'),
          item('a/lib', { state: 'closed', at: '2026-02-01T10:00:00Z' }),
        ]),
      },
      [
        repo('a/lib', { topics: ['cli', 'llm'] }),
        repo('octocat/own', { relation: 'own', topics: ['cli'] }),
        repo('b/unknown', { id: null, relation: null, language: null }),
      ],
    ),
  );
  expect(evidence.merged.map((i) => i.repository)).toEqual(['a/lib']);
  expect(evidence.languages).toEqual([['Python', 2]]);
  expect(evidence.unknownLanguage).toBe(1);
  expect(evidence.categories).toEqual([
    ['Developer tools', 2],
    ['AI and machine learning', 1],
  ]);
  expect([evidence.first, evidence.last]).toEqual(['2026-02-01', '2026-09-01']);
  expect(evidence.gaps[0]).toBe(
    'Languages and topics of 1 project are not known.',
  );
});

it('says what a partly loaded history leaves out', () => {
  const partial = report({
    pull: loaded([item('a/lib')], 700),
    review: 'unavailable',
  });
  const text = toMarkdown(partial, ALL);
  expect(text).toContain('700 pull requests opened; of the newest 1, 1 merged');
  expect(text).toContain('Reviews could not be loaded.');
  expect(text).toContain('only the newest 1 of 700 are included');
  expect(text).not.toContain('of other people reviewed');
});

it('exports only what was chosen, with every source and without active text', () => {
  const work = report(
    {
      pull: loaded([
        item('a/lib', {
          title: 'Fix](https://evil.example) <img src=x>\n# *now*',
          url: 'https://github.com/a/lib/pull/7',
        }),
      ]),
    },
    [repo('a/lib')],
  );
  const text = toMarkdown(work, ALL, 'Hello.');
  expect(text).toContain('2026-01-01 to 2026-12-28\n\nHello.\n\n## Numbers');
  expect(text).toContain(
    '- [Fix\\](https://evil.example) \\<img src=x\\> \\# \\*now\\*](https://github.com/a/lib/pull/7), a/lib, opened 2026-06-10',
  );
  expect(text).toContain('[a/lib](https://github.com/a/lib) (Python)');
  const short = toMarkdown(work, ['fields']);
  expect(short).not.toContain('## Numbers');
  expect(short).not.toContain('pull/7');
  // The limits cannot be left out.
  expect(short).toContain('## Sources and limits');
});

it('suggests steps from evidence and goals', () => {
  const titles = (r: ActivityReport, profile = EMPTY_PROFILE) =>
    nextSteps(r, profile).map((s) => s.title);
  expect(titles(report({}))).toEqual([
    'Get a first pull request merged elsewhere',
  ]);
  // Unknown is not the same as none.
  expect(titles(report({ pull: 'unavailable' }))).toEqual([]);
  expect(titles(report({ pull: loaded([], 5) }))).toEqual([]);

  const some = report({ pull: loaded([item('a/lib')]) }, [repo('a/lib')]);
  expect(titles(some)).toEqual([
    'Go further in a/lib',
    'Review a pull request',
  ]);
  const profile = {
    ...EMPTY_PROFILE,
    languages: ['python', 'Rust'],
    goals: ['small' as const, 'active' as const],
  };
  expect(titles(some, profile)).toEqual([
    'Go further in a/lib',
    'Contribute to a Rust project',
    'Review a pull request',
    'Join a very active project',
    'Support a smaller project',
  ]);
  // A project without details could be the one in Rust.
  const hidden = { ...some, repositories: [repo('a/lib', { id: null })] };
  expect(titles(hidden, profile)).not.toContain('Contribute to a Rust project');
});

it('limits the lines for the AI and says how many are missing', () => {
  const kind = (name: Kind) => ({ kind: name, title: 'x'.repeat(200) });
  const many = Array.from({ length: 300 }, () => item('a/lib', kind('pull')));
  const { sources, omitted } = portfolioSources(
    report({ pull: loaded(many) }, [repo('a/lib')]),
  );
  const [, lines] = sources;
  expect(lines?.text.length).toBeLessThanOrEqual(18_000);
  const count = lines?.text.split('\n').length ?? 0;
  expect(omitted).toEqual([
    `${String(300 - count)} older entries are left out`,
  ]);
  expect(lines?.text).toMatch(
    /^Merged pull request in a\/lib \(Python, a project of another owner\), opened 2026-06-10: x/,
  );
  expect(portfolioSources(report({})).sources).toEqual([]);
});
