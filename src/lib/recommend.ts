import type { RepositorySummary } from './github/schemas';
import { daysAgo } from './github/search';
import type { Profile } from './library';
import { CATEGORIES } from './topics';

/**
 * Explainable ranking, without scores or AI. A repository is ranked by how many of the things
 * the person asked for it can be shown to meet. Stars never affect the order. The method and its
 * limits are described in docs/RECOMMENDATIONS.md; change both together.
 */
export const SIGNALS = [
  'language',
  'interest',
  'category',
  'opportunity',
  'activity',
] as const;
export type SignalKind = (typeof SIGNALS)[number];

export interface Signal {
  kind: SignalKind;
  reason: string;
}

export interface Candidate {
  repository: RepositorySummary;
  /** GitHub confirmed these by returning the repository for a search that required them. */
  goodFirstIssues: boolean;
  helpWanted: boolean;
}

export interface Recommendation extends Candidate {
  signals: Signal[];
}

export interface CandidateSearch {
  query: string;
  goodFirstIssues: boolean;
  helpWanted: boolean;
}

const ACTIVE_DAYS = 7;
const RECENT_DAYS = 90;

export const hasPreferences = (profile: Profile | null): profile is Profile =>
  profile !== null &&
  profile.languages.length + profile.topics.length + profile.categories.length >
    0;

/** Which contribution labels suit this person. */
function wantedLabels({ level, goals }: Profile) {
  return {
    first: level !== 'experienced' || goals.includes('first'),
    help: level !== 'new' || goals.includes('help'),
  };
}

/**
 * GitHub cannot search for "any of these topics", so each topic needs its own search. `limit`
 * keeps the total well inside the per-minute search allowance.
 */
export function planSearches(
  profile: Profile,
  limit: number,
  now: number,
): CandidateSearch[] {
  const wanted = wantedLabels(profile);
  const labels = [
    ...(wanted.first ? ['good-first-issues:>=1'] : []),
    ...(wanted.help ? ['help-wanted-issues:>=1'] : []),
  ];
  const base = [
    ...profile.languages.map((name) =>
      name.includes(' ') ? `language:"${name}"` : `language:${name}`,
    ),
    `pushed:>=${daysAgo(profile.goals.includes('active') ? ACTIVE_DAYS : RECENT_DAYS, now)}`,
    profile.goals.includes('small') ? 'stars:10..1000' : 'stars:>=10',
    'is:public archived:false',
  ].join(' ');
  const subjects: (string | null)[] = [
    ...new Set([
      ...profile.topics,
      ...profile.categories.map((id) => CATEGORIES[id].topics[0]),
    ]),
  ];
  // Without a topic, the languages alone decide. With topics, this widens a narrow result.
  if (profile.languages.length > 0) {
    subjects.splice(Math.max(0, limit - 1), 0, null);
  }

  // Take every subject once before asking any of them about a second label.
  return labels
    .flatMap((_, round) =>
      subjects.map((topic, index) => ({
        topic,
        label: labels[(index + round) % labels.length] ?? '',
      })),
    )
    .slice(0, limit)
    .map(({ topic, label }) => ({
      query: [topic && `topic:${topic}`, base, label].filter(Boolean).join(' '),
      goodFirstIssues: label.startsWith('good'),
      helpWanted: label.startsWith('help'),
    }));
}

/** Everything about a repository that verifiably fits the person, with the reason in words. */
export function findSignals(
  { repository, goodFirstIssues, helpWanted }: Candidate,
  profile: Profile,
  now: number,
): Signal[] {
  const signals: Signal[] = [];
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const { language } = repository;
  if (language && profile.languages.some((name) => same(name, language))) {
    signals.push({
      kind: 'language',
      reason: `Mainly written in ${language}`,
    });
  }
  const interests = matchedInterests(repository, profile);
  if (interests.length > 0) {
    signals.push({ kind: 'interest', reason: `About ${list(interests)}` });
  }
  const categories = profile.categories.filter((id) =>
    CATEGORIES[id].topics.some((topic) => repository.topics.includes(topic)),
  );
  if (categories.length > 0) {
    signals.push({
      kind: 'category',
      reason: `Listed under ${list(categories.map((id) => CATEGORIES[id].name))}`,
    });
  }
  const labels = [
    ...(goodFirstIssues ? ['good first issues'] : []),
    ...(helpWanted ? ['help wanted issues'] : []),
  ];
  if (labels.length > 0) {
    signals.push({ kind: 'opportunity', reason: `Has open ${list(labels)}` });
  }
  if (
    repository.pushed_at &&
    now - Date.parse(repository.pushed_at) < ACTIVE_DAYS * 86_400_000
  ) {
    signals.push({ kind: 'activity', reason: 'Code pushed in the past week' });
  }
  return signals;
}

const matchedInterests = (repository: RepositorySummary, profile: Profile) =>
  profile.topics.filter((topic) => repository.topics.includes(topic));

const list = (items: string[]) =>
  new Intl.ListFormat('en', { type: 'conjunction' }).format(items);

/** The kinds of match this person's preferences make possible. */
export const askedFor = (profile: Profile): SignalKind[] =>
  SIGNALS.filter(
    (kind) =>
      (kind !== 'language' || profile.languages.length > 0) &&
      (kind !== 'interest' || profile.topics.length > 0) &&
      (kind !== 'category' || profile.categories.length > 0),
  );

/**
 * Order: most kinds of match, then most interests matched, then most contribution labels, then the
 * latest push. GitHub's own order is not used, because it favors popular repositories. The same
 * input always gives the same order.
 */
export function rank(
  candidates: Candidate[],
  profile: Profile,
  now: number,
): Recommendation[] {
  const merged = new Map<number, Candidate>();
  for (const candidate of candidates) {
    const known = merged.get(candidate.repository.id);
    merged.set(candidate.repository.id, {
      repository: known?.repository ?? candidate.repository,
      goodFirstIssues: candidate.goodFirstIssues || !!known?.goodFirstIssues,
      helpWanted: candidate.helpWanted || !!known?.helpWanted,
    });
  }
  return [...merged.values()]
    .map((candidate) => ({
      ...candidate,
      signals: findSignals(candidate, profile, now),
    }))
    .sort(
      (a, b) =>
        b.signals.length - a.signals.length ||
        matchedInterests(b.repository, profile).length -
          matchedInterests(a.repository, profile).length ||
        labelCount(b) - labelCount(a) ||
        pushed(b) - pushed(a) ||
        a.repository.id - b.repository.id,
    );
}

const pushed = ({ repository }: Candidate) =>
  repository.pushed_at ? Date.parse(repository.pushed_at) : 0;

const labelCount = (c: Candidate) =>
  Number(c.goodFirstIssues) + Number(c.helpWanted);
