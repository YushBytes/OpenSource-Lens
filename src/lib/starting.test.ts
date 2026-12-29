import { describe, expect, it } from 'vitest';
import { openQuestions, readRequest, relatedFiles } from './starting';

/** Balu90007/grain-size-stats, issue 2, as written. */
const GRAIN = {
  title: 'Add cumulative curve plot output',
  body: 'Optional matplotlib plot of cumulative weight % vs phi with percentile markers, saved as PNG from CLI (--plot). Keep plotting optional so core install stays light. Acceptance: example plot in README, test that file is created, no new required dependency.',
};
const texts = (quotes: { text: string }[]) => quotes.map((q) => q.text);
const comment = (login: string, body: string, association = 'NONE') => ({
  event: 'commented',
  created_at: '2026-12-29T05:54:20Z',
  html_url: `https://github.com/octo/demo/issues/2#${login}`,
  author_association: association,
  user: { login },
  body,
});

describe('readRequest', () => {
  it('keeps stated criteria apart from the description', () => {
    const { summary, criteria, proposed } = readRequest(GRAIN.body);
    expect(texts(criteria)).toEqual([
      'example plot in README',
      'test that file is created',
      'no new required dependency',
    ]);
    expect(texts(summary)).toEqual([
      'Optional matplotlib plot of cumulative weight % vs phi with percentile markers, saved as PNG from CLI (--plot).',
      'Keep plotting optional so core install stays light.',
    ]);
    expect(proposed).toEqual([]);
  });

  it('reads lists under a heading or a label, with their lines', () => {
    const body =
      '### Checklist\n\n- [x] I searched for the same issue before\n\n### Motivation\n\nThe cache paths are spread out.\n\n## Proposed work\n\n1. Measure it first.\n2. Build the tree.\n\n**Acceptance criteria:**\n- [ ] One root folder\n- [ ] Works on Linux, macOS\n\nThanks for reading all of this.';
    const request = readRequest(body);
    expect(request.criteria).toEqual([
      { text: 'One root folder', line: 15 },
      { text: 'Works on Linux, macOS', line: 16 },
    ]);
    expect(texts(request.proposed).slice(0, 2)).toEqual([
      'Measure it first.',
      'Build the tree.',
    ]);
    expect(texts(request.summary)).toContain('The cache paths are spread out.');
    expect(texts(request.summary).join()).not.toContain('I searched');
  });

  it('does not make up criteria', () => {
    const none = { summary: [], criteria: [], proposed: [] };
    expect(readRequest('')).toEqual(none);
    expect(readRequest('It crashes when I open a file.').criteria).toEqual([]);
    expect(texts(readRequest('Requirements: Linux, macOS.').criteria)).toEqual([
      'Linux, macOS',
    ]);
  });
});

describe('openQuestions', () => {
  const request = readRequest(GRAIN.body);
  const ask = (events: ReturnType<typeof comment>[]) =>
    openQuestions(GRAIN, request, events).map((q) => q.text);

  it('leaves the input of the plot open, and shows who already asked', () => {
    const asked = comment(
      'ann',
      'Hi! I’d like to work on this. Should the curve connect the seven points that `stats` accepts?',
    );
    expect(ask([asked])).toEqual([
      'Should the curve connect the seven points that `stats` accepts?',
      'Which input should the plot be made from?',
    ]);
    // A reply from the team may have answered it.
    expect(ask([asked, comment('boss', 'Yes.', 'OWNER')])).toEqual([
      'Which input should the plot be made from?',
    ]);
  });

  it('asks for criteria only when none were stated', () => {
    const issue = { title: 'It crashes', body: 'It crashes on start.' };
    expect(
      openQuestions(issue, readRequest(issue.body), []).map((q) => q.text),
    ).toEqual(['What has to be true for this to be accepted?']);
  });
});

describe('relatedFiles', () => {
  const text = `${GRAIN.title}\n${GRAIN.body}`;

  it('finds existing files by name, and tests', () => {
    expect(
      relatedFiles(
        [
          'README.md',
          'src/grain_size_stats/__init__.py',
          'src/grain_size_stats/cli.py',
          'src/grain_size_stats/plot_other.py',
          'tests/test_core.py',
        ],
        text,
      ),
    ).toEqual({
      code: [{ path: 'src/grain_size_stats/cli.py', words: ['cli'] }],
      tests: ['tests/test_core.py'],
      testCount: 1,
    });
  });

  it('needs the whole name in one place, and not in a link', () => {
    const issue =
      'The feature `allReduce` in custom_all_reduce_utils breaks a lang item. See https://example.com/deep/gemm';
    expect(
      relatedFiles(
        ['a/custom_all_reduce.py', 'a/lang-feature.md', 'a/gemm.py'],
        issue,
      ).code,
    ).toEqual([
      { path: 'a/custom_all_reduce.py', words: ['custom', 'all', 'reduce'] },
    ]);
  });

  it('does not pick from many tests when none fits', () => {
    const many = Array.from(
      { length: 9 },
      (_, i) => `tests/test_thing${String(i)}.py`,
    );
    expect(relatedFiles(many, text)).toEqual({
      code: [],
      tests: [],
      testCount: 9,
    });
    expect(relatedFiles([...many, 'tests/test_cli.py'], text).tests).toEqual([
      'tests/test_cli.py',
    ]);
  });
});
