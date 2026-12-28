import * as v from 'valibot';

export const Name = v.pipe(
  v.string(),
  v.regex(/^[\w.-]{1,100}$/),
  v.check((name) => name !== '.' && name !== '..'),
);
export const IssueNumber = v.pipe(v.number(), v.integer(), v.minValue(1));

export const GitHubPageSchema = v.variant('kind', [
  v.object({ kind: v.literal('repository'), owner: Name, repo: Name }),
  v.object({
    kind: v.literal('issue'),
    owner: Name,
    repo: Name,
    number: IssueNumber,
  }),
  v.object({
    kind: v.literal('pull'),
    owner: Name,
    repo: Name,
    number: IssueNumber,
  }),
  v.object({ kind: v.literal('profile'), login: Name }),
]);
export type GitHubPage = v.InferOutput<typeof GitHubPageSchema>;

/** First path segments that belong to GitHub itself, not to a user or organization. */
const RESERVED = new Set(
  `about account apps blog business codespaces collections contact copilot customer-stories
  dashboard discussions education enterprise events explore features gist github-copilot
  issues join login logout marketplace mobile models new nonprofit notifications orgs
  organizations pricing pulls readme repos resources search security sessions settings signup
  site solutions sponsors stars team teams topics trending users watching why-github`.split(
    /\s+/,
  ),
);

/**
 * Says what a browser tab shows. `null` means the tab is not on GitHub, or its address is hidden
 * from the extension; `unsupported` means a GitHub page with nothing to describe.
 */
export function parseGitHubUrl(
  address: string | undefined,
): GitHubPage | 'unsupported' | null {
  if (!address || !URL.canParse(address)) return null;
  const url = new URL(address);
  if (url.origin !== 'https://github.com') return null;

  const [first = '', second, section, number] = url.pathname
    .split('/')
    .filter(Boolean);
  const candidate =
    first === 'orgs' && second && section === undefined
      ? { kind: 'profile', login: second }
      : RESERVED.has(first.toLowerCase())
        ? null
        : !second
          ? { kind: 'profile', login: first }
          : section === 'issues' && /^\d+$/.test(number ?? '')
            ? {
                kind: 'issue',
                owner: first,
                repo: second,
                number: Number(number),
              }
            : section === 'pull' && /^\d+$/.test(number ?? '')
              ? {
                  kind: 'pull',
                  owner: first,
                  repo: second,
                  number: Number(number),
                }
              : { kind: 'repository', owner: first, repo: second };

  const page = v.safeParse(GitHubPageSchema, candidate);
  return page.success ? page.output : 'unsupported';
}
