import type * as v from 'valibot';
import type { Issue, Timeline } from './github/schemas';
import { readMarkdown, type Block, type Quote } from './markdown';
import { findOffer, ownSentences } from './offer';

/**
 * What someone needs before the first change, read from the issue by fixed rules. Quotations stay
 * quotations, a file is matched only by its name, and what no text answers becomes a question.
 */
export interface IssueRequest {
  /** How the description begins. */
  summary: Quote[];
  /** Conditions the issue itself calls acceptance criteria, requirements or similar. */
  criteria: Quote[];
  /** Work the issue proposes, which is not the same as what it requires. */
  proposed: Quote[];
}

const MAX_ITEMS = 8;
const MAX_CHARS = 300;
const CRITERIA =
  'acceptance(?: criteria| tests?)?|definition of done|done when|success criteria|requirements?|must have';
const PROPOSED =
  'proposed (?:work|changes?|solution|steps|implementation)|tasks?|to-?do|deliverables|what to do|steps to (?:do|implement)|implementation steps|scope';
/** Parts of issue forms that ask about the reporter, not about the work. */
const FORM =
  /\b(?:checklist|environment|versions?|system info|logs?|screenshots?|additional|related|resources|steps to reproduce|before you|prerequisites|code of conduct)\b/i;

const shorten = (text: string) =>
  text.length <= MAX_CHARS
    ? text
    : `${text.slice(0, MAX_CHARS).replace(/\s+\S*$/, '')} …`;
const sentencesIn = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-Z“"(`-])/);

export function readRequest(body: string): IssueRequest {
  const blocks = readMarkdown(body);
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const isItem = ({ line }: Block) =>
    /^\s*(?:[-*+]|\d+[.)])\s/.test(lines[line - 1] ?? '');
  const criteria = listed(blocks, CRITERIA, isItem);
  const proposed = listed(blocks, PROPOSED, isItem);

  const label = new RegExp(`^(?:${CRITERIA}|${PROPOSED})\\s*(?::|$)`, 'i');
  const taken = new Set([...criteria, ...proposed].map((q) => q.line));
  const summary: Quote[] = [];
  let form = false;
  for (const block of blocks) {
    if (block.kind === 'heading') form = FORM.test(block.text);
    if (block.kind !== 'text' || form) continue;
    for (const text of sentencesIn(block.text)) {
      // What follows a label is already listed under it.
      if (label.test(text)) break;
      if (taken.has(block.line) && isItem(block)) break;
      // A line that ends in a colon only introduces what follows it.
      if (text.split(' ').length < 4 || text.endsWith(':')) continue;
      if (summary.length === 3) break;
      summary.push({ text: shorten(text), line: block.line });
    }
  }
  return { summary, criteria, proposed };
}

/** Items under a heading or a label with one of these names. */
function listed(
  blocks: Block[],
  names: string,
  isItem: (block: Block) => boolean,
): Quote[] {
  const heading = new RegExp(`^(?:${names})\\b`, 'i');
  const label = new RegExp(`^(?:${names})\\s*(?::\\s*(.*))?$`, 'i');
  const found: Quote[] = [];
  const add = (text: string, line: number) => {
    if (text && found.length < MAX_ITEMS)
      found.push({ text: shorten(text), line });
  };
  blocks.forEach((block, index) => {
    if (block.kind === 'heading' && heading.test(block.text)) {
      for (const next of blocks.slice(index + 1)) {
        if (next.kind === 'heading') break;
        if (next.kind === 'text') add(next.text, next.line);
      }
    }
    if (block.kind !== 'text') return;
    const sentences = sentencesIn(block.text);
    const at = sentences.findIndex((s) => label.test(s));
    if (at < 0) return;
    const rest = label.exec(sentences[at] ?? '')?.[1];
    if (rest) {
      for (const part of splitList(rest)) add(part, block.line);
      return;
    }
    for (const next of blocks.slice(index + 1)) {
      if (next.kind !== 'text' || !isItem(next)) break;
      add(next.text, next.line);
    }
  });
  return found;
}

/** “a plot in the README, a test, no new dependency” is three conditions; “Linux, macOS” is not. */
function splitList(text: string): string[] {
  const clean = text.replace(/\.$/, '');
  if (clean.includes(';')) return clean.split(';').map((part) => part.trim());
  const parts = clean.split(',').map((part) => part.trim());
  return parts.length > 1 && parts.every((part) => part.split(' ').length > 1)
    ? parts
    : [clean];
}

export interface RelatedFiles {
  /** Files with a name that the issue uses, as words. */
  code: { path: string; words: string[] }[];
  tests: string[];
  /** Every test file that was found, not only those listed. */
  testCount: number;
}

const TEST =
  /(?:^|\/)(?:tests?|__tests__|specs?)\/.*\.\w+$|(?:^|\/)test_[^/]+$|[_.-](?:test|spec)s?\.\w+$/i;
/** Names that say nothing about what a file is for. */
const PLAIN = new Set(
  'index main init app utils util common types type base helpers helper lib mod setup config settings readme license changelog contributing makefile package test tests spec conftest version the and for with'.split(
    ' ',
  ),
);
const MAX_FILES = 5;

export function relatedFiles(paths: string[], text: string): RelatedFiles {
  const split = (written: string) =>
    written
      .replace(/([a-z\d])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  // The address of a page names many things that the issue is not about.
  const said = ` ${split(text.slice(0, 20_000).replace(/https?:\/\/\S+/g, ' ')).join(' ')} `;
  // The words have to stand together, or common ones would match half of a large project.
  const says = (words: string[]) =>
    [words.join(' '), `${words.join(' ')}s`].some((name) =>
      said.includes(` ${name} `),
    );
  const match = (path: string) => {
    const name = path.split('/').at(-1)?.replace(/\..*$/, '') ?? '';
    const words = split(name).filter((w) => w !== 'test' && w !== 'spec');
    return words.length > 0 &&
      words.some((word) => word.length > 2 && !PLAIN.has(word)) &&
      says(words)
      ? words
      : null;
  };
  const best = (list: string[]) =>
    list
      .flatMap((path) => {
        const words = match(path);
        return words ? [{ path, words }] : [];
      })
      .sort(
        (a, b) =>
          b.words.length - a.words.length ||
          a.path.split('/').length - b.path.split('/').length ||
          a.path.localeCompare(b.path),
      )
      .slice(0, MAX_FILES);
  const tests = paths.filter((path) => TEST.test(path));
  const fitting = best(tests).map((f) => f.path);
  return {
    code: best(paths.filter((path) => !TEST.test(path))),
    tests:
      fitting.length > 0 ? fitting : tests.length <= MAX_FILES ? tests : [],
    testCount: tests.length,
  };
}

export interface Question {
  text: string;
  /** Why it is open, from what was and was not read. */
  reason: string;
  /** The comment that asks it, when somebody already has. */
  url: string | null;
}

const RESULT =
  /\b(plot|chart|graph|diagram|figure|report|export|png|svg|pdf)\b/i;
const INPUT =
  /\b(?:inputs?|reads?|reading|given|takes?|accepts?|using|based on|from (?:the|an?|its|existing|stdin))\b/i;
const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/** What nobody has answered in the text that was read. */
export function openQuestions(
  issue: Pick<v.InferOutput<typeof Issue>, 'title' | 'body'>,
  { criteria }: IssueRequest,
  events: v.InferOutput<typeof Timeline>,
): Question[] {
  const comments = events.filter((e) => e.event === 'commented');
  const answered = comments.findLastIndex((e) =>
    TEAM.has(e.author_association ?? ''),
  );
  const asked = comments.slice(answered + 1).flatMap((comment) =>
    [...ownSentences(comment.body ?? '')]
      .filter(
        ({ text }) =>
          text.endsWith('?') && text.length > 20 && findOffer(text) === null,
      )
      .map(({ written }) => ({
        text: shorten(written.replace(/\s+/g, ' ')),
        reason: `${comment.user?.login ?? 'Someone'} asked this on the issue, and no reply from the team was read after it.`,
        url: comment.html_url?.startsWith('https://github.com/')
          ? comment.html_url
          : null,
      })),
  );
  const text = `${issue.title}\n${issue.body ?? ''}`;
  const result = RESULT.exec(text)?.[1];
  return [
    ...asked.slice(-3),
    ...(result && !INPUT.test(text)
      ? [
          {
            text: `Which input should the ${result} be made from?`,
            reason: `The issue names the ${result}, but no words about its input were recognized.`,
            url: null,
          },
        ]
      : []),
    ...(criteria.length === 0
      ? [
          {
            text: 'What has to be true for this to be accepted?',
            reason: 'No acceptance criteria were recognized in the issue.',
            url: null,
          },
        ]
      : []),
  ];
}
