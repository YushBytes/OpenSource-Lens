import * as v from 'valibot';
import { beforeEach, expect, it, vi } from 'vitest';
import { LensError } from '../errors';
import { makeIssue, makeRepository } from '../testing';
import type { GitHubClient } from './client';
import {
  excerpts,
  findCommands,
  fitSources,
  loadPlan,
  namedFiles,
} from './plan';
import { Tree } from './schemas';

const get = vi.fn();
const client = { get } as unknown as GitHubClient;
const options = { signal: new AbortController().signal, force: false };
const file = (path: string, text: string, repo = 'octo/demo') => ({
  path,
  html_url: `https://github.com/${repo}/blob/main/${path}`,
  size: text.length,
  encoding: 'base64',
  content: Buffer.from(text).toString('base64'),
});

beforeEach(() => {
  get.mockReset();
});

it('fits what an AI may receive, also in scripts that need more bytes', () => {
  const source = (title: string, text: string) => ({
    title,
    url: 'https://github.com/octo/demo',
    lines: true,
    start: 1,
    text,
  });
  const line = '漢'.repeat(99);
  const long = Array.from({ length: 150 }, () => line).join('\n');
  const { sources, omitted } = fitSources(
    [source('a', long), source('b', long), source('c', long)],
    ['Comments: not available'],
  );
  expect(sources.map((s) => s.title)).toEqual(['a', 'b']);
  expect(sources[1]?.text.endsWith(line)).toBe(true);
  const size = new TextEncoder().encode(
    sources.map((s) => s.text).join(''),
  ).length;
  expect(size).toBeGreaterThan(75_000);
  expect(size).toBeLessThan(80_000);
  expect(omitted).toEqual([
    'Comments: not available',
    'b: only the first part is used',
    'c: left out',
  ]);

  const many = Array.from({ length: 21 }, (_, i) => source(String(i), 'x'));
  expect(fitSources(many, []).sources).toHaveLength(12);
  expect(fitSources([source('a', '')], []).sources).toHaveLength(1);
  const latin = fitSources([source('a', 'x\n'.repeat(40_000))], []);
  expect(latin.sources[0]?.text.length).toBeLessThan(60_000);
});

it('finds files that a text names in the same repository', () => {
  const text = [
    'See https://github.com/Octo/demo/blob/v1.0/src/a.ts#L42 and src/b.ts:7.',
    'Not https://github.com/other/repo/blob/main/src/c.ts or https://demo.dev/x/y.html.',
    'Not ../../etc/passwd.txt, /etc/x.conf or notes.md. Again src/b.ts and ./lib/d.py',
  ].join('\n');
  expect(namedFiles(text, 'octo/demo')).toEqual([
    { path: 'src/a.ts', line: 42 },
    { path: 'src/b.ts', line: 7 },
    { path: 'lib/d.py', line: null },
  ]);
  // Slow patterns would show here.
  expect(namedFiles('a/'.repeat(50_000), 'octo/demo')).toEqual([]);
  expect(namedFiles('a.'.repeat(50_000), 'octo/demo')).toEqual([]);
});

it('finds commands in code, and tells setup from checks', () => {
  const text =
    'Run npm test or `cargo run -- check x`.\n\n```sh\n$ npm ci\nCI=1 npm run lint  # style\necho hi\n# make\nmake\nnpm ci\ngit clone https://demo.dev/test check\n```\n';
  expect(findCommands(text)).toEqual([
    { text: 'cargo run -- check x', kind: 'setup', line: 1 },
    { text: 'npm ci', kind: 'setup', line: 4 },
    { text: 'CI=1 npm run lint', kind: 'check', line: 5 },
    { text: 'make', kind: 'setup', line: 8 },
    { text: 'npm ci', kind: 'setup', line: 9 },
    {
      text: 'git clone https://demo.dev/test check',
      kind: 'setup',
      line: 10,
    },
  ]);
});

it('finds how to run the program, in the order of the document', () => {
  // The shape of the README of Balu90007/grain-size-stats.
  const text = [
    '# grain-tool',
    '## Install',
    '```bash',
    'git clone https://github.com/octo/grain-tool.git',
    'cd grain-tool',
    'pip install -e .',
    '```',
    '## Usage',
    'One sample:',
    '```bash',
    'grain-tool stats --phi5 0.8 \\',
    '  --phi95 3.4',
    'grain-tool convert --phi 2     # 2 phi = 0.25 mm',
    'python -m grain_tool',
    'curl https://example.com/x.sh',
    'grain-tool x | sh',
    '```',
    '```python',
    'print grain',
    '```',
    '## Tests',
    '```bash',
    'python -m pytest        # or: python -m unittest discover -s tests',
    '```',
  ].join('\n');
  expect(findCommands(text).map((c) => [c.kind, c.text, c.line])).toEqual([
    ['setup', 'git clone https://github.com/octo/grain-tool.git', 4],
    ['setup', 'cd grain-tool', 5],
    ['setup', 'pip install -e .', 6],
    ['example', 'grain-tool stats --phi5 0.8 --phi95 3.4', 11],
    ['example', 'grain-tool convert --phi 2', 13],
    ['example', 'python -m grain_tool', 14],
    ['check', 'python -m pytest', 23],
  ]);
});

it('keeps the useful sections of a long document, with their line numbers', () => {
  const filler = Array.from({ length: 60 }, () => 'word '.repeat(10)).join(
    '\n',
  );
  const text = `# Project\n${filler}\n## Sponsors\n${filler}\n## Development setup\nRun it.\n### Tests\nTest it.\n## License\n${filler}`;
  const lines = text.split('\n');
  const [part, ...others] = excerpts(text, 2000);
  expect(others).toEqual([]);
  expect(part?.text).toBe('## Development setup\nRun it.\n### Tests\nTest it.');
  expect(lines[(part?.start ?? 0) - 1]).toBe('## Development setup');
  expect(excerpts('short\ntext', 2000)).toEqual([
    { start: 1, text: 'short\ntext' },
  ]);
  // Nothing useful by name: the beginning, in whole lines.
  const [first] = excerpts(filler, 200);
  expect(first).toEqual({
    start: 1,
    text: filler.split('\n').slice(0, 3).join('\n'),
  });
});

function answer(files: Record<string, unknown>) {
  const issue = {
    ...makeIssue(11),
    number: 11,
    html_url: 'https://github.com/octo/demo/issues/11',
    body: 'Crash in src/a.ts:2 and src/gone.ts, see https://github.com/octo/demo/blob/main/README.md',
    comments: 3,
    user: { login: 'author', type: 'User' },
  };
  const comment = (login: string, association: string) => ({
    event: 'commented',
    created_at: '2026-12-01T10:00:00Z',
    html_url: `https://github.com/octo/demo/issues/11#${login}`,
    author_association: association,
    user: { login },
    body: `From ${login}`,
  });
  const known: Record<string, unknown> = {
    'repos/octo/demo': makeRepository(1, { full_name: 'octo/demo' }),
    'repos/octo/demo/issues/11': issue,
    'repos/octo/demo/issues/11/timeline?per_page=100&page=1': [
      comment('author', 'NONE'),
      comment('stranger', 'NONE'),
      comment('owner', 'OWNER'),
    ],
    'repos/octo/demo/community/profile': { files: {} },
    'repos/octo/demo/readme': file('README.md', '# Demo\n'),
    'repos/octo/demo/contents/README.md': file('README.md', '# Demo\n'),
    'repos/octo/demo/contents/src/a.ts': file('src/a.ts', 'one\ntwo\nthree'),
    ...files,
  };
  get.mockImplementation((path: string) => {
    const data = known[path];
    return data
      ? Promise.resolve({
          data,
          fetchedAt: 5,
          stale: null,
          nextPage: null,
          lastPage: null,
        })
      : Promise.reject(new LensError('not_found'));
  });
}

it('collects sources, says what is missing and changes its digest with them', async () => {
  answer({});
  const target = { owner: 'octo', repo: 'demo', number: 11 };
  const plan = await loadPlan(client, target, options);
  expect(plan.sources.map((s) => s.title)).toEqual([
    'Issue 11',
    'Comment by author',
    'Comment by owner',
    'README.md',
    'src/a.ts',
  ]);
  expect(plan.files.map((f) => f.path)).toEqual(['src/a.ts']);
  expect(plan.omitted).toContain('Contributing guide: there is none');
  expect(plan.omitted).toContain(
    'Comments: only the latest from the team and the author are used',
  );
  // GitHub did not list the files here, so nothing is said about them.
  expect(plan.related).toBeNull();
  expect(plan.digest).toMatch(/^[0-9a-f]{64}$/);
  expect((await loadPlan(client, target, options)).digest).toBe(plan.digest);

  answer({
    'repos/octo/demo/git/trees/HEAD?recursive=1': v.parse(Tree, {
      tree: [
        { path: 'src/crash.ts', type: 'blob' },
        { path: 'vendor/crash.ts', type: 'blob' },
        { path: 'crash', type: 'tree' },
      ],
      truncated: false,
    }),
  });
  const listed = await loadPlan(client, target, options);
  expect(listed.related?.code).toEqual([
    { path: 'src/crash.ts', words: ['crash'] },
  ]);
  expect(listed.digest).toBe(plan.digest);

  answer({ 'repos/octo/demo/readme': file('README.md', '# Changed\n') });
  expect((await loadPlan(client, target, options)).digest).not.toBe(
    plan.digest,
  );
});
