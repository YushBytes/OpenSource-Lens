import { describe, expect, it } from 'vitest';
import {
  introduction,
  MAX_DOCUMENT_CHARS,
  outline,
  plainText,
  readMarkdown,
  requirements,
} from './markdown';

describe('plainText', () => {
  it.each([
    ['**Bold**, _quiet_ and `code`', 'Bold, quiet and code'],
    ['Use `rg <pattern>` and `a**b**c`', 'Use rg <pattern> and a**b**c'],
    ['[Read this](https://x.y) or [that][1]', 'Read this or that'],
    ['[![badge](a.svg)](https://x.y) Text', 'Text'],
    ['snake_case_name and 2 * 3 * 4', 'snake_case_name and 2 * 3 * 4'],
    ['Fast &amp; small&nbsp;tool', 'Fast & small tool'],
    ['a &mdash; b &#39;c&#x27; &unknown; &#0;d', "a — b 'c' &unknown; d"],
    ['a <img src=x onerror="alert(1)"> b', 'a b'],
  ])('reads %s', (source, text) => {
    expect(plainText(source)).toBe(text);
  });
});

describe('readMarkdown', () => {
  it('keeps the line numbers of the file', () => {
    const blocks = readMarkdown(
      '---\ntitle: x\n---\n<!-- two\nlines -->\n# Title\n\nFirst line\nsecond line\n\n- one\n- two\n\n```sh\nnpm test\n```\n\nEnd\n---\n',
    );
    expect(blocks.map(({ kind, text, line }) => [kind, text, line])).toEqual([
      ['heading', 'Title', 6],
      ['text', 'First line second line', 8],
      ['text', 'one', 11],
      ['text', 'two', 12],
      ['code', 'npm test', 15],
      ['heading', 'End', 18],
    ]);
  });

  it('survives unclosed markup and reads only the start of a huge file', () => {
    expect(readMarkdown('Text\n```\nnever closed')).toHaveLength(2);
    expect(readMarkdown('Text <!-- never closed\nmore')).toHaveLength(1);
    const huge = `${'word '.repeat(MAX_DOCUMENT_CHARS / 5)}\n\nlate`;
    expect(readMarkdown(huge).at(-1)?.text).not.toBe('late');
  });

  it('stays fast on input made to slow it down', () => {
    const start = performance.now();
    const pieces = [
      '[',
      '<',
      '*',
      '_a',
      '`',
      '![',
      '<!--',
      '# ',
      '[x](',
      '\n<',
    ];
    for (const piece of [
      ...pieces,
      'open issue ',
      'add ',
      '\n- open issue ai ',
    ]) {
      requirements(
        readMarkdown(piece.repeat(MAX_DOCUMENT_CHARS / piece.length)),
      );
    }
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

it('quotes the opening sentences, not badges or short labels', () => {
  const blocks = readMarkdown(
    '# Tool\n\n[![b](b.svg)](c)\n\nDocs | Chat\n\nTool turns your notes into slides for a talk.\n\nInstall it by running the command below:\n\n## Install\n\n## Usage\n',
  );
  expect(introduction(blocks)).toEqual([
    { text: 'Tool turns your notes into slides for a talk.', line: 7 },
  ]);
  expect(outline(blocks).map(({ text }) => text)).toEqual(['Install', 'Usage']);
});

it('quotes what a guide asks for, and claims nothing else', () => {
  const guide = readMarkdown(
    '# Contributing\n\nThanks! Please open an issue before starting large work.\n\nAll changes must include tests.\n\nYou must sign the CLA.\n',
  );
  expect(requirements(guide).map(({ id, line }) => [id, line])).toEqual([
    ['discuss', 3],
    ['tests', 5],
    ['agreement', 7],
  ]);
  expect(requirements(guide)[0]?.text).toBe(
    'Please open an issue before starting large work.',
  );
  expect(
    requirements(readMarkdown('Be kind. Have fun with the class.')),
  ).toEqual([]);
});
