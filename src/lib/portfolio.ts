import {
  coveredSince,
  itemsOf,
  KINDS,
  localDate,
  type Activity,
  type ActivityReport,
  type GoalKind,
  type Kind,
} from './github/activity';
import { NO_ISSUE_FILTERS, toIssueParams } from './github/issues';
import type { Source } from './github/plan';
import { NO_FILTERS, toParams } from './github/search';
import type { Profile } from './library';
import { CATEGORIES, type Category } from './topics';

/**
 * Turns loaded public contributions into a description that someone can check, edit and use.
 * It counts what is there. It never rates a person or guesses a skill, a role or an employer.
 */
export interface Evidence {
  /** Main language of each project, by number of projects. */
  languages: [string, number][];
  topics: [string, number][];
  categories: [string, number][];
  /** Projects without loaded details, or for which GitHub names no language. */
  unknownLanguage: number;
  /** Merged into projects of other people, newest first. */
  merged: Activity[];
  own: number;
  others: number;
  /** Days on which the oldest and newest loaded work was opened. */
  first: string | null;
  last: string | null;
  /** What the numbers leave out, in sentences. */
  gaps: string[];
}

const rank = (names: string[]) => {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].sort(
    ([a, x], [b, y]) => y - x || a.localeCompare(b, 'en'),
  );
};
const day = (time: string) => localDate(new Date(time));

export function evidenceOf(report: ActivityReport): Evidence {
  const items = itemsOf(report.work);
  const { repositories } = report;
  const others = new Set(
    repositories.filter((r) => r.relation === 'other').map((r) => r.name),
  );
  const languages = repositories.flatMap((r) => r.language ?? []);
  const oldest = items.at(-1);
  const newest = items[0];
  return {
    languages: rank(languages),
    topics: rank(repositories.flatMap((r) => r.topics)).slice(0, 12),
    categories: rank(
      repositories.flatMap((r) =>
        (Object.keys(CATEGORIES) as Category[])
          .filter((key) =>
            CATEGORIES[key].topics.some((topic) => r.topics.includes(topic)),
          )
          .map((key) => CATEGORIES[key].name),
      ),
    ),
    unknownLanguage: repositories.length - languages.length,
    merged: items.filter(
      (i) =>
        i.kind === 'pull' && i.state === 'merged' && others.has(i.repository),
    ),
    own: repositories.filter((r) => r.relation === 'own').length,
    others: others.size,
    first: oldest ? day(oldest.at) : null,
    last: newest ? day(newest.at) : null,
    gaps: gapsOf(report),
  };
}

function gapsOf(report: ActivityReport): string[] {
  const missing = (Object.keys(KINDS) as Kind[]).flatMap((kind) => {
    const work = report.work[kind];
    if (work === 'unavailable') return [`${KINDS[kind]} could not be loaded.`];
    if (work.complete) return [];
    const since = coveredSince(report, kind);
    return [
      `${KINDS[kind]}: only the newest ${String(work.items.length)} of ${String(work.total)} are included${since ? `, back to ${day(since)}` : ''}.`,
    ];
  });
  const unknown = report.repositories.filter((r) => r.id === null).length;
  return [
    ...missing,
    ...(unknown > 0
      ? [
          `Languages and topics of ${String(unknown)} ${unknown === 1 ? 'project' : 'projects'} are not known.`,
        ]
      : []),
    'Private work, commits without a pull request and deleted repositories are not included.',
  ];
}

export interface Step {
  title: string;
  why: string;
  link: { label: string; href: string };
  goal?: { kind: GoalKind; target: number };
}

const issuesLink = (part: Partial<typeof NO_ISSUE_FILTERS>) =>
  `#/issues?${toIssueParams({ ...NO_ISSUE_FILTERS, unassigned: true, ...part }).toString()}`;
const searchLink = (part: Partial<typeof NO_FILTERS>) =>
  `#/search?${toParams({ ...NO_FILTERS, ...part }).toString()}`;
const NEWCOMER = ['good first issue', 'help wanted'];

/** Ideas that follow from fixed rules. Each says what it is based on, and none is a judgment. */
export function nextSteps(
  report: ActivityReport,
  profile: Profile | null,
): Step[] {
  const evidence = evidenceOf(report);
  const known = (kind: Kind) => {
    const work = report.work[kind];
    return work !== 'unavailable' && work.complete;
  };
  const steps: Step[] = [];
  const languages = profile?.languages.length
    ? profile.languages
    : evidence.languages.slice(0, 1).map(([name]) => name);
  const spoken = languages.length > 0 ? ` in ${languages.join(' or ')}` : '';

  if (known('pull') && evidence.merged.length === 0) {
    steps.push({
      title: 'Get a first pull request merged elsewhere',
      why: 'In this period, none was merged into a project of someone else.',
      link: {
        label: `Find issues for newcomers${spoken}`,
        href: issuesLink({ languages, labels: NEWCOMER }),
      },
      goal: { kind: 'merged', target: 1 },
    });
  }
  const familiar = rank(evidence.merged.map((i) => i.repository))[0];
  if (familiar) {
    const [repo, count] = familiar;
    steps.push({
      title: `Go further in ${repo}`,
      why: `${String(count)} merged pull ${count === 1 ? 'request shows' : 'requests show'} that its way of working is familiar.`,
      link: {
        label: 'See its open issues',
        href: issuesLink({ scope: 'repo', repo }),
      },
    });
  }
  // A language can hide behind missing details, so this needs every project's.
  const seen = new Set(evidence.languages.map(([name]) => name.toLowerCase()));
  const unseen = profile?.languages.find((l) => !seen.has(l.toLowerCase()));
  if (unseen && report.repositories.every((r) => r.id !== null)) {
    steps.push({
      title: `Contribute to a ${unseen} project`,
      why: `Your preferences name ${unseen}, but no project in this period uses it as its main language.`,
      link: {
        label: `Find ${unseen} issues`,
        href: issuesLink({ languages: [unseen], labels: NEWCOMER }),
      },
    });
  }
  const reviews = report.work.review;
  if (reviews !== 'unavailable' && reviews.total === 0) {
    const repo =
      familiar?.[0] ??
      report.repositories.find((r) => r.relation === 'other')?.name;
    if (repo) {
      steps.push({
        title: 'Review a pull request',
        why: `No reviews of other people’s work in this period. ${repo} is a project you have taken part in.`,
        link: {
          label: 'See its open pull requests',
          href: `https://github.com/${repo}/pulls`,
        },
        goal: { kind: 'reviews', target: 1 },
      });
    }
  }
  const why = 'It is one of the goals in your preferences.';
  if (profile?.goals.includes('help')) {
    steps.push({
      title: 'Help where maintainers ask',
      why,
      link: {
        label: `Find wanted help${spoken}`,
        href: issuesLink({ languages, labels: ['help wanted'] }),
      },
    });
  }
  if (profile?.goals.includes('active')) {
    steps.push({
      title: 'Join a very active project',
      why,
      link: {
        label: 'Find projects that changed this week',
        href: searchLink({ languages, activity: 'week', helpWanted: true }),
      },
    });
  }
  if (profile?.goals.includes('small')) {
    steps.push({
      title: 'Support a smaller project',
      why,
      link: {
        label: 'Find projects with fewer than 500 stars',
        href: searchLink({
          languages,
          minStars: 10,
          maxStars: 499,
          activity: 'month',
          helpWanted: true,
        }),
      },
    });
  }
  return steps.slice(0, 5);
}

export const SECTIONS = {
  summary: 'Numbers',
  fields: 'Languages and topics',
  projects: 'Projects',
  merged: 'Merged pull requests',
} as const;
export type SectionKey = keyof typeof SECTIONS;
const MAX_LISTED = 30;

/** Titles come from strangers. As Markdown they must not add links, images or HTML. */
const plain = (text: string) =>
  text.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>|#~!&]/g, '\\$&');
const counted = (count: number, one: string, many = `${one}s`) =>
  `${String(count)} ${count === 1 ? one : many}`;
const list = (ranked: [string, number][]) =>
  ranked
    .map(([name, count]) => `${plain(name)} (${counted(count, 'project')})`)
    .join(', ');
const range = (report: ActivityReport) =>
  `${day(report.from)} to ${localDate(new Date(report.to ?? report.fetchedAt))}`;

/** The numbers, as sentences that hold only what was loaded. */
function facts(report: ActivityReport, evidence: Evidence): string[] {
  const { pull, issue, review } = report.work;
  const ofPulls = (state: Activity['state'][]) =>
    pull === 'unavailable'
      ? 0
      : pull.items.filter((i) => state.includes(i.state)).length;
  const loaded =
    pull !== 'unavailable' && !pull.complete
      ? ` of the newest ${String(pull.items.length)}`
      : '';
  const partly = Object.values(report.work).every(
    (work) => work !== 'unavailable' && work.complete,
  )
    ? ''
    : ', in what is included';
  return [
    pull !== 'unavailable' &&
      `${counted(pull.total, 'pull request')} opened;${loaded ? `${loaded},` : ''} ${String(ofPulls(['merged']))} merged, ${String(ofPulls(['open', 'draft']))} still open, ${String(ofPulls(['closed']))} closed without merging`,
    evidence.merged.length > 0 &&
      `${counted(evidence.merged.length, 'pull request')} merged into projects of other owners${partly}`,
    issue !== 'unavailable' && `${counted(issue.total, 'issue')} opened`,
    review !== 'unavailable' &&
      `${counted(review.total, 'pull request')} of other people reviewed`,
    `Work in ${counted(evidence.others, 'project')} of other owners${partly}`,
  ].filter((text) => text !== false);
}

/** A document to edit. Every entry links to its source on GitHub. */
export function toMarkdown(
  report: ActivityReport,
  sections: SectionKey[],
  intro = '',
): string {
  const evidence = evidenceOf(report);
  const has = (key: SectionKey) => sections.includes(key);
  const profile = `https://github.com/${report.login}`;
  const blocks = [
    `# Open-source contributions of ${plain(report.name ?? report.login)}`,
    `[${plain(report.login)}](${profile}) on GitHub, ${range(report)}`,
    intro.trim(),
  ];
  const add = (title: string, lines: string[]) => {
    if (lines.length > 0) blocks.push(`## ${title}`, lines.join('\n'));
  };
  if (has('summary')) {
    add(
      SECTIONS.summary,
      facts(report, evidence).map((text) => `- ${text}`),
    );
  }
  if (has('fields')) {
    add(
      SECTIONS.fields,
      [
        evidence.languages.length > 0 &&
          `- Main languages of the projects: ${list(evidence.languages)}`,
        evidence.categories.length > 0 &&
          `- Kinds of project: ${list(evidence.categories)}`,
        evidence.topics.length > 0 &&
          `- Topics of the projects: ${list(evidence.topics)}`,
      ].filter((text) => text !== false),
    );
  }
  if (has('projects')) {
    const { repositories } = report;
    add(SECTIONS.projects, [
      ...repositories
        .slice(0, MAX_LISTED)
        .map(({ name, language, relation, counts }) => {
          const work = [
            counts.pull && counted(counts.pull, 'pull request'),
            counts.issue && counted(counts.issue, 'issue'),
            counts.review && counted(counts.review, 'review'),
          ].filter(Boolean);
          const about = [
            language && plain(language),
            relation === 'own' && 'own project',
            relation === 'fork' && 'own fork',
          ].filter(Boolean);
          return `- [${plain(name)}](https://github.com/${name})${about.length > 0 ? ` (${about.join(', ')})` : ''}: ${work.join(', ')}`;
        }),
      ...(repositories.length > MAX_LISTED
        ? [`- And ${String(repositories.length - MAX_LISTED)} more`]
        : []),
    ]);
  }
  if (has('merged')) {
    const { merged } = evidence;
    add(`${SECTIONS.merged} in projects of other owners`, [
      ...merged
        .slice(0, MAX_LISTED)
        .map(
          (i) =>
            `- [${plain(i.title)}](${i.url}), ${plain(i.repository)}, opened ${day(i.at)}`,
        ),
      ...(merged.length > MAX_LISTED
        ? [`- And ${String(merged.length - MAX_LISTED)} more`]
        : []),
    ]);
  }
  add('Sources and limits', [
    `Public data from GitHub’s search, loaded on ${localDate(new Date(report.fetchedAt))}. ${evidence.gaps.join(' ')}`,
  ]);
  return `${blocks.filter(Boolean).join('\n\n')}\n`;
}

/** The service accepts 20,000 characters in one source. */
const MAX_SOURCE_CHARS = 18_000;
const STATES = {
  merged: 'Merged',
  open: 'Open',
  draft: 'Draft',
  closed: 'Closed, not merged',
};

/** One line per fact, so that a statement can point at the contribution it comes from. */
export function portfolioSources(report: ActivityReport): {
  sources: Source[];
  omitted: string[];
} {
  const evidence = evidenceOf(report);
  const languages = new Map(report.repositories.map((r) => [r.name, r]));
  const items = itemsOf(report.work);
  if (items.length === 0) return { sources: [], omitted: [] };
  const url = `https://github.com/${report.login}`;
  const lines: string[] = [];
  let size = 0;
  for (const item of items) {
    const project = languages.get(item.repository);
    const whose =
      project?.relation === 'other'
        ? 'a project of another owner'
        : project?.relation === 'own'
          ? 'own project'
          : project?.relation === 'fork'
            ? 'own fork'
            : 'owner relation not known';
    const what =
      item.kind === 'review'
        ? 'Reviewed pull request'
        : `${STATES[item.state]} ${item.kind === 'pull' ? 'pull request' : 'issue'}`;
    const line = `${what} in ${item.repository} (${[project?.language, whose].filter(Boolean).join(', ')}), opened ${day(item.at)}: ${item.title.replace(/\s+/g, ' ')}`;
    if (size + line.length + 1 > MAX_SOURCE_CHARS) break;
    size += line.length + 1;
    lines.push(line);
  }
  const summary = [
    `Period: ${range(report)}`,
    ...facts(report, evidence),
    evidence.languages.length > 0 &&
      `Main languages of the projects: ${list(evidence.languages)}`,
    evidence.categories.length > 0 &&
      `Kinds of project: ${list(evidence.categories)}`,
    ...evidence.gaps,
  ].filter((text) => text !== false);
  const source = (title: string, text: string[]): Source => ({
    title,
    url,
    lines: false,
    start: 1,
    text: text.join('\n'),
  });
  return {
    sources: [source('Numbers', summary), source('Contributions', lines)],
    omitted:
      lines.length < items.length
        ? [`${String(items.length - lines.length)} older entries are left out`]
        : [],
  };
}
