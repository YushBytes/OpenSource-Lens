import type * as v from 'valibot';
import type { LensErrorData } from '../errors';
import type { GitHubClient } from './client';
import { digestOf, fitSources, sha256, type Source } from './plan';
import { part, type Part } from './research';
import {
  ChangedFiles,
  CheckRuns,
  CommitStatus,
  PullCommits,
  PullRequest,
  Reviews,
} from './schemas';

export type FileKind =
  | 'code'
  | 'tests'
  | 'docs'
  | 'dependencies'
  | 'automation'
  | 'media'
  | 'generated';
export interface FileChange {
  path: string;
  /** The former name, when it was moved. */
  from: string | null;
  status: string;
  kind: FileKind;
  additions: number;
  deletions: number;
  patch: string | null;
  /** Whether the patch holds every changed line. */
  complete: boolean;
  url: string;
}
export interface Check {
  name: string;
  result: 'passed' | 'failed' | 'waiting' | 'skipped';
  url: string | null;
}
export interface Verdict {
  login: string;
  state: 'approved' | 'changes requested' | 'commented' | 'dismissed';
  /** `outside` when GitHub does not list the person as a member. */
  from: 'team' | 'outside' | 'bot';
  /** Whether it was given for the newest commit. */
  current: boolean;
  url: string;
  time: string | null;
}
export interface Review {
  pull: v.InferOutput<typeof PullRequest>;
  linked: { name: string; url: string }[];
  files: Part<FileChange[]>;
  commits: Part<{ title: string; url: string }[]>;
  checks: Part<{ list: Check[]; total: number }>;
  verdicts: Part<Verdict[]>;
  /** What an AI would receive. */
  sources: Source[];
  omitted: string[];
  digest: string;
  fetchedAt: number;
  stale: LensErrorData | null;
}

const MAX_FILE_PAGES = 3;
/** Of all patches together, so that a huge change cannot stall the page. */
const MAX_PATCHES = 400_000;
const MAX_SOURCES = 12;
const MAX_SENT = 50_000;
const MAX_SENT_FILE = 9000;
const MAX_DESCRIPTION = 8000;

export async function loadReview(
  client: GitHubClient,
  { owner, repo, number }: { owner: string; repo: string; number: number },
  options: { signal: AbortSignal; force: boolean },
): Promise<Review> {
  const base = `repos/${owner}/${repo}`;
  const path = `${base}/pulls/${String(number)}`;
  // First, because the checks belong to its newest commit, and a wrong number stops here.
  const main = await client.get(path, PullRequest, options);
  const pull = main.data;
  const { sha } = pull.head;
  const [files, commits, reviews, runs, status] = await Promise.all([
    part(
      client.getPages(`${path}/files?per_page=100`, ChangedFiles, {
        ...options,
        maxPages: MAX_FILE_PAGES,
      }),
    ),
    part(client.get(`${path}/commits?per_page=100`, PullCommits, options)),
    part(
      client.getPages(`${path}/reviews?per_page=100`, Reviews, {
        ...options,
        maxPages: 2,
      }),
    ),
    part(
      client.get(
        `${base}/commits/${sha}/check-runs?per_page=100`,
        CheckRuns,
        options,
      ),
    ),
    part(
      client.get(
        `${base}/commits/${sha}/status?per_page=100`,
        CommitStatus,
        options,
      ),
    ),
  ]);

  const changes =
    typeof files === 'string'
      ? files
      : await describeFiles(files.items, pull.html_url);
  const { sources, omitted } = chooseSources(pull, changes);
  return {
    pull,
    linked: linkedIssues(pull.body ?? '', `${owner}/${repo}`),
    files: changes,
    commits:
      typeof commits === 'string'
        ? commits
        : commits.data.map((c) => ({
            title: c.commit.message,
            url: c.html_url,
          })),
    checks: summarizeChecks(
      typeof runs === 'string' ? null : runs.data,
      typeof status === 'string' ? null : status.data,
    ),
    verdicts:
      typeof reviews === 'string'
        ? reviews
        : latestVerdicts(reviews.items, pull),
    sources,
    omitted,
    digest: await digestOf(sources),
    fetchedAt: main.fetchedAt,
    stale: main.stale,
  };
}

const KINDS: [FileKind, RegExp][] = [
  [
    'media',
    /\.(png|jpe?g|gif|webp|avif|ico|svg|bmp|mp[34]|webm|mov|wav|ogg|woff2?|ttf|otf|pdf|psd)$/i,
  ],
  [
    'generated',
    /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|cargo\.lock|poetry\.lock|uv\.lock|pipfile\.lock|gemfile\.lock|composer\.lock|go\.sum|flake\.lock)$|\.(min\.(js|css)|map|snap)$|(^|\/)(dist|vendor|node_modules|__snapshots__)\//i,
  ],
  ['automation', /^\.(github|circleci|gitlab|buildkite)\/|^\.gitlab-ci\.yml$/i],
  [
    'tests',
    /(^|\/)(tests?|__tests__|specs?|e2e|testdata|fixtures?)\/|(^|\/)(test_[^/]*|conftest)\.py$|[._-](test|spec)s?\.[a-z]+$|Tests?\.(java|kt|cs|swift)$/,
  ],
  [
    'dependencies',
    /(^|\/)(package\.json|cargo\.toml|pyproject\.toml|requirements[^/]*\.txt|go\.mod|gemfile|composer\.json|pom\.xml|build\.gradle(\.kts)?|pubspec\.yaml)$/i,
  ],
  [
    'docs',
    /\.(md|mdx|rst|adoc|txt)$|(^|\/)(docs?|documentation)\/|(^|\/)(license|readme|changelog|\.changeset)/i,
  ],
];
/** Told from the path alone. */
export const kindOf = (path: string): FileKind =>
  KINDS.find(([, pattern]) => pattern.test(path))?.[0] ?? 'code';

async function describeFiles(
  files: v.InferOutput<typeof ChangedFiles>,
  pullUrl: string,
): Promise<FileChange[]> {
  let left = MAX_PATCHES;
  const kept = files.map((file) => {
    left -= file.patch?.length ?? 0;
    return left > 0 ? file.patch : null;
  });
  return Promise.all(
    files.map(async (file, index) => {
      const patch = kept[index] ?? null;
      const lines = patch === null ? [] : readPatch(patch);
      const count = (kind: DiffLine['kind']) =>
        lines.filter((line) => line.kind === kind).length;
      return {
        path: file.filename,
        from: file.previous_filename,
        status: file.status,
        kind: kindOf(file.filename),
        additions: file.additions,
        deletions: file.deletions,
        patch,
        complete:
          count('added') === file.additions &&
          count('removed') === file.deletions,
        url: `${pullUrl}/files#diff-${await sha256(file.filename)}`,
      };
    }),
  );
}

export interface DiffLine {
  kind: 'added' | 'removed' | 'same' | 'note';
  before: number | null;
  after: number | null;
  text: string;
}

/** Gives the lines of a patch their numbers in the old and the new file. */
export function readPatch(patch: string): DiffLine[] {
  let before = 0;
  let after = 0;
  return patch.split('\n').map((line) => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      before = Number(hunk[1]);
      after = Number(hunk[2]);
      return { kind: 'note', before: null, after: null, text: line };
    }
    const text = line.slice(1);
    if (line.startsWith('+'))
      return { kind: 'added', before: null, after: after++, text };
    if (line.startsWith('-'))
      return { kind: 'removed', before: before++, after: null, text };
    // "\ No newline at end of file"
    if (line.startsWith('\\'))
      return { kind: 'note', before: null, after: null, text };
    return { kind: 'same', before: before++, after: after++, text };
  });
}

/** Issues that merging closes, going by GitHub's keywords in the description. */
export function linkedIssues(
  body: string,
  repository: string,
): { name: string; url: string }[] {
  const pattern =
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d{1,10})|([\w.-]+\/[\w.-]+)?#(\d{1,10}))\b/gi;
  // Remarks are not shown on GitHub, and templates keep examples in them.
  const text = body.slice(0, 50_000).replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  const found = [...text.matchAll(pattern)].map(
    ([, urlName, urlNumber, name, number]) => {
      const home = urlName ?? name ?? repository;
      const id = urlNumber ?? number ?? '';
      return {
        name: home === repository ? `#${id}` : `${home}#${id}`,
        url: `https://github.com/${home}/issues/${id}`,
      };
    },
  );
  return [...new Map(found.map((f) => [f.url, f])).values()].slice(0, 10);
}

const RESULTS: Record<string, Check['result']> = {
  success: 'passed',
  neutral: 'skipped',
  skipped: 'skipped',
  stale: 'skipped',
  pending: 'waiting',
};
const safeUrl = (url: string | null) =>
  url?.startsWith('https://') ? url : null;

/** Checks and older statuses together. When either is missing, the picture is not complete. */
export function summarizeChecks(
  runs: v.InferOutput<typeof CheckRuns> | null,
  status: v.InferOutput<typeof CommitStatus> | null,
): Review['checks'] {
  if (!runs || !status) return 'unavailable';
  const list: Check[] = [
    ...runs.check_runs.map((run) => ({
      name: run.name,
      result:
        run.status !== 'completed'
          ? ('waiting' as const)
          : (RESULTS[run.conclusion ?? ''] ?? 'failed'),
      url: safeUrl(run.html_url),
    })),
    ...status.statuses.map((s) => ({
      name: s.context,
      result: RESULTS[s.state] ?? 'failed',
      url: safeUrl(s.target_url),
    })),
  ];
  const total = runs.total_count + status.total_count;
  if (total === 0) return 'none';
  const order = ['failed', 'waiting', 'passed', 'skipped'];
  list.sort((a, b) => order.indexOf(a.result) - order.indexOf(b.result));
  return { list, total };
}

const STATES: Record<string, Verdict['state']> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes requested',
  COMMENTED: 'commented',
  DISMISSED: 'dismissed',
};
const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/** The standing opinion of each reviewer. A later comment does not undo an approval. */
export function latestVerdicts(
  reviews: v.InferOutput<typeof Reviews>,
  pull: Pick<v.InferOutput<typeof PullRequest>, 'user' | 'head'>,
): Part<Verdict[]> {
  const latest = new Map<string, Verdict>();
  for (const review of reviews) {
    const state = STATES[review.state];
    const login = review.user?.login;
    if (!state || !login || login === pull.user?.login) continue;
    if (state === 'commented' && latest.has(login)) continue;
    latest.set(login, {
      login,
      state,
      from:
        review.user?.type === 'Bot'
          ? 'bot'
          : TEAM.has(review.author_association)
            ? 'team'
            : 'outside',
      current: review.commit_id === pull.head.sha,
      url: review.html_url,
      time: review.submitted_at,
    });
  }
  return latest.size > 0 ? [...latest.values()] : 'none';
}

/** The description and the patches that matter most, within what the service accepts. */
function chooseSources(
  pull: v.InferOutput<typeof PullRequest>,
  files: Part<FileChange[]>,
): Pick<Review, 'sources' | 'omitted'> {
  const cut = (text: string, max: number) =>
    text.length > max
      ? text.slice(0, Math.max(1, text.lastIndexOf('\n', max)))
      : text;
  const description = `${pull.title}\n\n${pull.body ?? ''}`.trimEnd();
  const sources: Source[] = [
    {
      title: 'Description',
      url: pull.html_url,
      lines: false,
      start: 1,
      text: cut(description, MAX_DESCRIPTION),
    },
  ];
  const omitted: string[] = [];
  if (description.length > MAX_DESCRIPTION)
    omitted.push('Description: only the beginning is used');
  if (typeof files === 'string')
    return { sources, omitted: [...omitted, 'Changed files: not available'] };

  const order: FileKind[] = [
    'code',
    'automation',
    'dependencies',
    'tests',
    'docs',
  ];
  const useful = files
    .filter((f) => f.patch?.trim() && f.kind !== 'generated')
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  let left = MAX_SENT;
  for (const file of useful) {
    if (sources.length === MAX_SOURCES || left < 500) break;
    const patch = file.patch ?? '';
    const text = cut(patch, Math.min(left, MAX_SENT_FILE));
    if (!text.trim()) continue;
    left -= text.length;
    sources.push({
      title: file.path,
      url: file.url,
      lines: false,
      start: 1,
      text,
    });
    if (text.length < patch.length || !file.complete)
      omitted.push(`${file.path}: only the first part of the change is used`);
  }
  const rest = pull.changed_files - (sources.length - 1);
  if (rest > 0)
    omitted.push(
      rest === 1
        ? '1 changed file is left out'
        : `${String(rest)} changed files are left out`,
    );
  return fitSources(sources, omitted);
}

export interface Question {
  ask: string;
  /** What this page knows about it. Never an answer. */
  known: string;
}

const number = (count: number) => count.toLocaleString('en');
const files = (count: number) =>
  count === 1 ? '1 file' : `${number(count)} files`;

/** What to think about while reading, each with the evidence that is at hand. */
export function reviewQuestions(review: Review): Question[] {
  const { pull, linked } = review;
  const list = typeof review.files === 'string' ? null : review.files;
  const of = (kind: FileKind) => list?.filter((f) => f.kind === kind) ?? [];
  const partial = list !== null && list.length < pull.changed_files;
  const words = (pull.body ?? '')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .split(/\s+/)
    .filter(Boolean).length;
  const questions: Question[] = [
    {
      ask: 'Is it clear what this changes and why?',
      known:
        (words === 0
          ? 'The description is empty.'
          : `The description has ${words === 1 ? '1 word' : `${String(words)} words`}.`) +
        (linked.length > 0
          ? ` It closes ${linked.map((l) => l.name).join(', ')}.`
          : ' It names no issue that it closes.'),
    },
  ];
  if (!list) {
    questions.push({
      ask: 'Do the changed files fit the purpose?',
      known: 'The files are not available here. Read them on GitHub.',
    });
    return questions;
  }
  const code = of('code').length;
  const tests = of('tests').length;
  const suffix = partial
    ? ` Only ${files(list.length)} of ${number(pull.changed_files)} were looked at.`
    : '';
  if (code > 0)
    questions.push({
      ask: 'Would a test fail without this change?',
      known:
        (tests > 0
          ? `${files(tests)} with tests changed, next to ${files(code)} of code.`
          : `No changed file looks like a test, next to ${files(code)} of code.`) +
        suffix,
    });
  if (pull.changed_files > 20 || pull.additions + pull.deletions > 1000)
    questions.push({
      ask: 'Could this be split into smaller changes?',
      known: `It changes ${files(pull.changed_files)} and ${number(pull.additions + pull.deletions)} lines.`,
    });
  const dependencies = of('dependencies');
  if (dependencies.length > 0)
    questions.push({
      ask: 'Is every new or updated dependency needed and trusted?',
      known: `${dependencies
        .map((f) => f.path)
        .slice(0, 3)
        .join(', ')} changed.`,
    });
  const automation = of('automation');
  if (automation.length > 0)
    questions.push({
      ask: 'Do the changes to automation run code or use secrets?',
      known: `${automation
        .map((f) => f.path)
        .slice(0, 3)
        .join(', ')} changed.`,
    });
  const unread = list.filter((f) => !f.complete).length;
  if (unread > 0 || partial)
    questions.push({
      ask: 'What is in the parts that this page cannot show?',
      known:
        `${unread > 0 ? `${files(unread)} cannot be shown completely.` : ''}${suffix}`.trim(),
    });
  if (code > 0 && of('docs').length === 0)
    questions.push({
      ask: 'Does something users see change, without a word in the documentation?',
      known: `No documentation file changed.${suffix}`,
    });
  return questions;
}
