import { readMarkdown } from '../markdown';
import {
  readRequest,
  relatedFiles,
  openQuestions,
  type IssueRequest,
  type Question,
  type RelatedFiles,
} from '../starting';
import type { GitHubClient } from './client';
import { loadGuide, loadIssue, readTimeline, type IssueBrief } from './issues';
import { part, textOf } from './research';
import { File, Tree } from './schemas';

/** Consecutive lines of one public document: what a person or an AI can check a statement against. */
export interface Source {
  title: string;
  url: string;
  /** Whether single lines can be linked to on GitHub. */
  lines: boolean;
  /** The number of the first line in the original. */
  start: number;
  text: string;
}
export type CommandKind = 'setup' | 'check' | 'example';
export interface FoundCommand {
  text: string;
  kind: CommandKind;
  title: string;
  url: string;
  line: number;
}
export interface Plan {
  brief: IssueBrief;
  sources: Source[];
  /** What was left out or could not be read, in words. */
  omitted: string[];
  commands: FoundCommand[];
  /** Files the issue names that exist. */
  files: { path: string; url: string }[];
  /** Files whose names fit the issue, or `null` when GitHub did not list the files. */
  related: (RelatedFiles & { url: string; truncated: boolean }) | null;
  request: IssueRequest;
  questions: Question[];
  /** Changes when the sources do, so that nothing is sent that was not shown first. */
  digest: string;
}

/** What the service accepts at most, with room for what it adds. */
const MAX_SOURCES = 12;
const MAX_CHARS = 60_000;
const MAX_BYTES = 80_000;
const MAX_ISSUE = 10_000;
const MAX_COMMENT = 2500;
const MAX_COMMENTS = 3;
const MAX_DOCUMENT = 9000;
const MAX_FILE_LINES = 160;
const MAX_FILES = 3;
const MAX_LINE = 500;
const SLOW_MS = 60 * 60_000;
const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

export async function loadPlan(
  client: GitHubClient,
  target: { owner: string; repo: string; number: number },
  options: { signal: AbortSignal; force: boolean },
): Promise<Plan> {
  const base = `repos/${target.owner}/${target.repo}`;
  const brief = await loadIssue(client, target, options);
  const { issue } = brief;
  // The brief has just read these, so they come from the cache.
  const again = { ...options, force: false, freshMs: SLOW_MS };
  const paths = namedFiles(issue.body ?? '', `${target.owner}/${target.repo}`);
  const [timeline, guide, readme, tree, ...files] = await Promise.all([
    part(
      readTimeline(client, `${base}/issues/${String(target.number)}`, again),
    ),
    readGuide(client, base, brief.guide, again),
    part(client.get(`${base}/readme`, File, again)),
    part(client.get(`${base}/git/trees/HEAD?recursive=1`, Tree, again)),
    ...paths
      .slice(0, MAX_FILES)
      .map(({ path }) =>
        part(client.get(`${base}/contents/${path}`, File, again)),
      ),
  ]);

  const omitted: string[] = [];
  const sources: Source[] = [];
  const add = (
    title: string,
    url: string,
    text: string,
    max: number,
    lines = false,
  ) => {
    const parts = excerpts(text, max);
    for (const p of parts) sources.push({ title, url, lines, ...p });
    const kept = parts.reduce((sum, p) => sum + p.text.split('\n').length, 0);
    const all = text.split('\n').length;
    if (kept < all)
      omitted.push(
        `${title}: ${String(kept)} of ${String(all)} lines are used`,
      );
  };

  add(
    `Issue ${String(issue.number)}`,
    issue.html_url,
    `${issue.title}\n\n${issue.body ?? ''}`.trimEnd(),
    MAX_ISSUE,
  );
  if (typeof timeline === 'string') omitted.push('Comments: not available');
  else {
    const comments = timeline.events.filter(
      (e) =>
        e.event === 'commented' &&
        e.body?.trim() &&
        e.html_url?.startsWith('https://github.com/') &&
        (TEAM.has(e.author_association ?? '') ||
          e.user?.login === issue.user?.login),
    );
    for (const c of comments.slice(-MAX_COMMENTS)) {
      add(
        `Comment by ${c.user?.login ?? 'someone'}`,
        c.html_url ?? '',
        c.body ?? '',
        MAX_COMMENT,
      );
    }
    if (issue.comments > Math.min(comments.length, MAX_COMMENTS))
      omitted.push(
        'Comments: only the latest from the team and the author are used',
      );
  }

  const commands: FoundCommand[] = [];
  for (const [name, file] of [
    ['Contributing guide', guide],
    ['README', readme],
  ] as const) {
    if (typeof file === 'string') {
      omitted.push(
        `${name}: ${file === 'none' ? 'there is none' : 'not available'}`,
      );
      continue;
    }
    const text = textOf(file.data);
    if (text === null) {
      omitted.push(`${name}: too large to read here`);
      continue;
    }
    add(file.data.path, file.data.html_url, text, MAX_DOCUMENT, true);
    commands.push(
      ...findCommands(text).map((c) => ({
        ...c,
        title: file.data.path,
        url: file.data.html_url,
      })),
    );
  }
  const found: Plan['files'] = [];
  files.forEach((file, index) => {
    const named = paths[index];
    if (typeof file === 'string' || !named) return;
    const { path, html_url: url } = file.data;
    // Issue forms often link to the guide, which is already here.
    if (sources.some((s) => s.url === url)) return;
    found.push({ path, url });
    const text = textOf(file.data);
    if (text === null) return;
    const all = text.replace(/\r\n?/g, '\n').split('\n');
    const first = Math.max(0, (named.line ?? 1) - 1 - MAX_FILE_LINES / 4);
    const lines = all.slice(first, first + MAX_FILE_LINES);
    const shown = clip(lines, MAX_DOCUMENT);
    if (!shown.trim()) return;
    sources.push({
      title: path,
      url,
      lines: true,
      start: first + 1,
      text: shown,
    });
    const count = shown.split('\n').length;
    if (count < all.length)
      omitted.push(
        `${path}: ${String(count)} of ${String(all.length)} lines are used`,
      );
  });

  const fitted = fitSources(
    sources.filter((s) => s.text.trim()),
    omitted,
  );
  const request = readRequest(issue.body ?? '');
  const branch = brief.repository?.default_branch ?? 'HEAD';
  return {
    brief,
    request,
    questions: openQuestions(
      issue,
      request,
      typeof timeline === 'string' ? [] : timeline.events,
    ),
    related:
      typeof tree === 'string'
        ? null
        : {
            ...relatedFiles(
              tree.data.tree.map((f) => f.path),
              `${issue.title}\n${issue.body ?? ''}`,
            ),
            truncated: tree.data.truncated,
            url: `https://github.com/${target.owner}/${target.repo}/blob/${encodeURIComponent(branch)}/`,
          },
    ...fitted,
    commands: (['setup', 'check', 'example'] as const).flatMap((kind) =>
      unique(
        commands.filter((c) => c.kind === kind),
        (c) => c.text,
      ).slice(0, 6),
    ),
    files: found,
    digest: await digestOf(fitted.sources),
  };
}

/** The guide can live in another repository, which `loadGuide` has already worked out. */
async function readGuide(
  client: GitHubClient,
  base: string,
  guide: Awaited<ReturnType<typeof loadGuide>>,
  options: { signal: AbortSignal; force: boolean; freshMs: number },
) {
  if (typeof guide === 'string') return guide;
  const [, owner, repo] = new URL(guide.url).pathname.split('/');
  const home = owner && repo ? `repos/${owner}/${repo}` : base;
  return part(client.get(`${home}/contents/${guide.path}`, File, options));
}

const bytes = (text: string) => new TextEncoder().encode(text).length;

/**
 * Keeps whole lines from the start, as far as an AI request may go. It counts bytes too, because
 * text that is not Latin costs several times as much per character.
 */
export function fitSources(sources: Source[], omitted: string[]) {
  let chars = 0;
  let size = 0;
  const kept: Source[] = [];
  const cut: string[] = [];
  for (const source of sources) {
    if (kept.length === MAX_SOURCES) {
      cut.push(`${source.title}: left out`);
      continue;
    }
    const lines = source.text.split('\n');
    size += bytes(source.title) + 100;
    let count = 0;
    for (const [i, line] of lines.entries()) {
      // The service writes the number, a bar and a space before each line.
      const more = bytes(line) + String(source.start + i).length + 3;
      if (chars + line.length + 1 > MAX_CHARS || size + more > MAX_BYTES) break;
      chars += line.length + 1;
      size += more;
      count++;
    }
    if (count > 0)
      kept.push({ ...source, text: lines.slice(0, count).join('\n') });
    if (count < lines.length)
      cut.push(
        `${source.title}: ${count === 0 ? 'left out' : 'only the first part is used'}`,
      );
  }
  return { sources: kept, omitted: [...new Set([...omitted, ...cut])] };
}

export const digestOf = (sources: Source[]) => sha256(JSON.stringify(sources));

export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

/** The first of each, in their order. */
function unique<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const known = seen.has(key(item));
    seen.add(key(item));
    return !known;
  });
}

/** Whole lines, as many as fit. */
function clip(lines: string[], max: number): string {
  const kept: string[] = [];
  let length = 0;
  for (const line of lines) {
    const short = line.slice(0, MAX_LINE);
    length += short.length + 1;
    if (length > max) break;
    kept.push(short);
  }
  return kept.join('\n');
}

const USEFUL =
  /contribut|develop|build|test|set ?up|install|getting started|run|quick ?start|pull request|structure|architecture/i;

/** The whole text when it fits, otherwise the sections that matter for a contribution. */
export function excerpts(
  text: string,
  max: number,
): { start: number; text: string }[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const whole = clip(lines, max);
  if (whole.split('\n').length === lines.length)
    return [{ start: 1, text: whole }];
  const headings = readMarkdown(text).filter((b) => b.kind === 'heading');
  const parts: { start: number; text: string }[] = [];
  let left = max;
  let end = 0;
  headings.forEach((heading, index) => {
    // The title of a document covers all of it, so it selects nothing.
    if (index === 0 || heading.line <= end || !USEFUL.test(heading.text))
      return;
    if (parts.length === 3 || left < 200) return;
    const next = headings
      .slice(index + 1)
      .find((h) => h.level <= heading.level);
    const part = clip(
      lines.slice(heading.line - 1, next && next.line - 1),
      left,
    );
    if (!part.trim()) return;
    end = heading.line - 1 + part.split('\n').length;
    left -= part.length;
    parts.push({ start: heading.line, text: part });
  });
  return parts.length > 0 ? parts : [{ start: 1, text: whole }];
}

const PATH = /(?:[\w@.-]+\/)+[\w@.-]*\.[A-Za-z]\w{0,7}/;

/** Paths of files in this repository that the text names, by address or by name. */
export function namedFiles(
  text: string,
  repository: string,
): { path: string; line: number | null }[] {
  const short = text.slice(0, 20_000);
  const found: { path: string; line: number | null }[] = [];
  const add = (path = '', line?: string) => {
    if (!path.split('/').some((p) => p === '' || p === '.' || p === '..'))
      found.push({ path, line: line ? Number(line) : null });
  };
  const links =
    /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/[^/\s]+\/([\w@./-]+)(?:#L(\d{1,7}))?/g;
  for (const [, name, path, line] of short.matchAll(links)) {
    if (name?.toLowerCase() === repository.toLowerCase()) add(path, line);
  }
  const plain = short.replace(/\bhttps?:\/\/\S+/g, ' ');
  const names = new RegExp(
    `(?<![\\w@./-])(?:\\./)?(${PATH.source})(?::(\\d{1,7}))?`,
    'g',
  );
  for (const [, path, line] of plain.matchAll(names)) add(path, line);
  return unique(found, (f) => f.path);
}

const TOOL =
  'git clone|(?:npm|pnpm|yarn|bun|npx|make|cargo|go|python3?|pip3?|uv|poetry|pdm|hatch|pytest|tox|nox|docker|bundle|rake|mvn|gradle|\\./gradlew|\\./mvnw|cmake|ninja|meson|dotnet|mix|composer|just|task|nix|bazel|zig|swift|flutter|dart|deno|rustup|corepack|pre-commit)';
const COMMAND = new RegExp(
  `^(?:\\$ |> )?((?:[A-Z][A-Z0-9_]*=\\S* )*(?:(?:${TOOL}) [^\\n]{1,200}|make|pytest|tox|nox|yarn))$`,
);
const CHECK =
  /[ :](?:tests?|check|lint|clippy|fmt|format|typecheck|spec|verify|vet)\b|\b(?:pytest|tox|nox|pre-commit run)\b/i;
const SETUP = /^git clone|\binstall\b/;
/** Getting ready to run something, which is not yet running it. */
const PREPARE =
  /\b(?:install|ci|sync|venv|build|compile|clone|add|init|bootstrap|setup|configure|pull|create|update|generate)\b/;

/** Where documents show how the finished program is used. */
const USAGE =
  /\b(?:usage|examples?|quick ?start|getting started|try it|demo|command[- ]line|cli|running)\b/i;
/** A program of the project's own, in a block marked as shell. Nothing that chains or redirects. */
const PROGRAM = /^(?:\$ |> )?([a-z][\w.-]{1,40} [^\n|;&`<>$]{1,300})$/;
const NOT_PROGRAMS =
  /^(?:cd|curl|wget|sudo|su|rm|mv|cp|mkdir|echo|export|cat|source|sh|bash|zsh|chmod|chown|kill|ssh|scp|brew|apt|apt-get|dnf|yum|pacman|choco|winget|scoop|git|gh|gem|set|unset|ls)\b/;

/**
 * Commands that a document shows in code blocks, or in the middle of its text. They are only ever
 * shown, with their source. Nothing here runs one.
 */
export function findCommands(
  text: string,
): { text: string; kind: CommandKind; line: number }[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const read = (raw: string, line: number, usage = false, shell = false) => {
    // A remark after the command is not part of it.
    const bare = raw.trim().replace(/\s+#\s.*$/, '');
    const command = COMMAND.exec(bare)?.[1];
    if (command) {
      // What follows `--` belongs to the program that is run, not to the tool.
      const own = command.split(' -- ')[0] ?? '';
      const kind: CommandKind =
        CHECK.test(own) && !SETUP.test(own)
          ? 'check'
          : usage && !PREPARE.test(own)
            ? 'example'
            : 'setup';
      return [{ text: command, kind, line }];
    }
    const program = usage && shell ? PROGRAM.exec(bare)?.[1] : undefined;
    return program && !NOT_PROGRAMS.test(program)
      ? [{ text: program, kind: 'example' as const, line }]
      : [];
  };

  const found: ReturnType<typeof findCommands> = [];
  let headings: { level: number; text: string }[] = [];
  for (const block of readMarkdown(text)) {
    if (block.kind === 'heading') {
      headings = [...headings.filter((h) => h.level < block.level), block];
    }
    if (block.kind !== 'code') continue;
    // The title of a document covers all of it, so it says nothing about one block.
    const usage = headings.some((h) => h.level > 1 && USAGE.test(h.text));
    const shell = /^\s*[`~]{3,}\s*(?:sh|bash|shell|zsh|console)\b/i.test(
      lines[block.line - 2] ?? '',
    );
    let cloned = false;
    let start = 0;
    let joined = '';
    block.text.split('\n').forEach((raw, index) => {
      if (!joined) start = block.line + index;
      // A backslash at the end carries a command on to the next line.
      const more = /^(.*?)\s*\\$/.exec(raw);
      joined = `${joined}${(more?.[1] ?? raw).trim()} `;
      if (more) return;
      const command = joined.trim();
      joined = '';
      const into = /^(?:\$ )?(cd [\w./-]+)$/.exec(command)?.[1];
      if (cloned && into)
        found.push({ text: into, kind: 'setup', line: start });
      const next = read(command, start, usage, shell);
      cloned = next[0]?.text.startsWith('git clone') ?? false;
      found.push(...next);
    });
  }
  return [
    ...found,
    ...lines.flatMap((raw, index) =>
      [...raw.matchAll(/(?<!`)`([^`]{3,200})`(?!`)/g)].flatMap(([, code]) =>
        read(code ?? '', index + 1),
      ),
    ),
  ].sort((a, b) => a.line - b.line);
}
