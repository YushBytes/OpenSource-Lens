import type { IssueSummary, RepositorySummary } from './github/schemas';
import type { Profile } from './library';

/**
 * Explainable issue ranking, without scores or AI. It follows the same rules as the repository
 * recommendations. The method is described in docs/RECOMMENDATIONS.md; change both together.
 */
export const ISSUE_SIGNALS = [
  'language',
  'interest',
  'opportunity',
  'free',
  'quiet',
  'activity',
] as const;
export type IssueSignalKind = (typeof ISSUE_SIGNALS)[number];

export interface IssueSignal {
  kind: IssueSignalKind;
  reason: string;
}
export interface IssueCandidate {
  issue: IssueSummary;
  /** `owner/name` */
  repository: string;
  /** What is known about the repository, when it came from a list of repositories. */
  details: RepositorySummary | null;
  /** The languages the search required. */
  languages: string[];
}
export interface IssueMatch extends IssueCandidate {
  signals: IssueSignal[];
}

const RECENT_DAYS = 30;

/** Labels maintainers commonly use to ask for outside help. */
const HELP =
  /\bgood[ -]?(?:first|second)[ -]?(?:issue|bug)|\bhelp[ -]?wanted\b|\bfirst[ -]?timers?\b|\bbeginner|\bup[ -]for[ -]grabs\b|\bstarter\b|\bcontributions? welcome\b/i;
const EASY =
  /\b(?:easy|beginner|starter|trivial|good[ -]?first|first[ -]?timers?|low[ -]hanging)/i;
/** Medium alone usually means priority, so it counts only next to a word about difficulty. */
const HARD =
  /\b(?:hard|difficult|complex|expert|advanced|intermediate)\b|\b(?:difficulty|effort|level|E)\W*medium\b/i;

export const helpLabels = (labels: string[]) =>
  labels.filter((label) => HELP.test(label));

/** Only what a maintainer wrote on a label. Without one, the difficulty is unknown. */
export const difficultyLabel = (labels: string[]) =>
  labels.find((label) => EASY.test(label) || HARD.test(label)) ?? null;

/** The kinds of match this person's preferences make possible. */
export const askedOfIssues = (profile: Profile | null): IssueSignalKind[] =>
  ISSUE_SIGNALS.filter(
    (kind) =>
      (kind !== 'language' || !!profile?.languages.length) &&
      (kind !== 'interest' || !!profile?.topics.length),
  );

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const list = (items: string[], type: 'conjunction' | 'disjunction') =>
  new Intl.ListFormat('en', { type }).format(items);

export function issueSignals(
  { issue, details, languages }: IssueCandidate,
  profile: Profile | null,
  now: number,
): IssueSignal[] {
  const signals: IssueSignal[] = [];
  const mine = (name: string) =>
    profile?.languages.some((own) => same(own, name)) ?? false;
  if (details?.language && mine(details.language)) {
    signals.push({
      kind: 'language',
      reason: `In a project written mainly in ${details.language}`,
    });
  } else if (!details && languages.length > 0 && languages.every(mine)) {
    signals.push({
      kind: 'language',
      reason: `In a project written mainly in ${list(languages, 'disjunction')}`,
    });
  }
  const interests = matchedInterests({ issue, details }, profile);
  if (interests.length > 0) {
    signals.push({
      kind: 'interest',
      reason: `About ${list(interests, 'conjunction')}`,
    });
  }
  const help = helpLabels(issue.labels);
  if (help.length > 0) {
    signals.push({
      kind: 'opportunity',
      reason: `Project label ${list(
        help.slice(0, 2).map((label) => `“${label}”`),
        'conjunction',
      )}`,
    });
  }
  if (issue.state === 'open' && issue.assignees.length === 0) {
    signals.push({ kind: 'free', reason: 'No assignee on GitHub' });
  }
  if (issue.state === 'open' && issue.comments === 0) {
    signals.push({ kind: 'quiet', reason: 'No comments yet' });
  }
  if (now - Date.parse(issue.updated_at) < RECENT_DAYS * 86_400_000) {
    signals.push({ kind: 'activity', reason: 'Updated in the past 30 days' });
  }
  return signals;
}

/** Interests that are a topic of the repository, a label, or a word in the title. */
function matchedInterests(
  { issue, details }: Pick<IssueCandidate, 'issue' | 'details'>,
  profile: Profile | null,
) {
  const words = ` ${[issue.title, ...issue.labels]
    .join(' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')} `;
  return (profile?.topics ?? []).filter(
    (topic) =>
      details?.topics.includes(topic) ||
      words.includes(` ${topic.replaceAll('-', ' ')} `),
  );
}

/**
 * Order: most kinds of match, then most interests matched, then the latest update, then the
 * issue's ID. The same input always gives the same order.
 */
export const rankIssues = (
  candidates: IssueCandidate[],
  profile: Profile | null,
  now: number,
): IssueMatch[] =>
  candidates
    .map((candidate) => ({
      ...candidate,
      signals: issueSignals(candidate, profile, now),
    }))
    .sort(
      (a, b) =>
        b.signals.length - a.signals.length ||
        matchedInterests(b, profile).length -
          matchedInterests(a, profile).length ||
        b.issue.updated_at.localeCompare(a.issue.updated_at) ||
        a.issue.id - b.issue.id,
    );
