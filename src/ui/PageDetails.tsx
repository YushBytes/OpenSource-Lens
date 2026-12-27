import type { ReactNode } from 'react';
import type {
  IssueData,
  PageData,
  ProfileData,
  PullRequestData,
  RepositoryData,
} from '@/lib/github/load';
import { formatCompact, formatCount } from './format';
import { Ago, Day, Fact, Facts, Section, TextLink, Unavailable } from './parts';

interface Summary {
  context: ReactNode;
  title: string;
  state?: string;
  description?: string | null;
  /** The three facts most worth knowing first. The popup shows only these. */
  facts: ReactNode;
  /** A fourth fact for the popup, which the full view shows in its own section. */
  guide?: ReactNode;
}

export function summarizePage(data: PageData): Summary {
  switch (data.kind) {
    case 'repository': {
      const { repository, community, openPullRequests } = data;
      const [owner = '', name = ''] = repository.full_name.split('/');
      return {
        context: `${owner} /`,
        title: name,
        description: repository.description,
        ...(repository.archived && { state: 'Archived: read only' }),
        guide: (
          <Fact label="Contributing guide">
            <FileLink
              known={community !== null}
              file={community?.contributing}
            />
          </Fact>
        ),
        facts: (
          <>
            <Fact label="Last push">
              {repository.pushed_at ? (
                <Ago time={repository.pushed_at} />
              ) : (
                <Unavailable />
              )}
            </Fact>
            <Fact label="Open issues">
              {!repository.has_issues ? (
                'Turned off'
              ) : openPullRequests === null ? (
                <Unavailable />
              ) : (
                // GitHub's own count includes pull requests.
                formatCount(
                  Math.max(0, repository.open_issues_count - openPullRequests),
                )
              )}
            </Fact>
          </>
        ),
      };
    }
    case 'issue': {
      const { issue } = data;
      return {
        context: `${repositoryOf(issue.html_url)} #${String(issue.number)}`,
        title: issue.title,
        state:
          issue.state === 'open'
            ? 'Open issue'
            : issue.state_reason === 'not_planned'
              ? 'Closed as not planned'
              : 'Closed issue',
        facts: (
          <>
            <Fact label="Assigned to">
              {listNames(issue.assignees) ?? 'Nobody'}
            </Fact>
            <Fact label="Comments">{formatCount(issue.comments)}</Fact>
            <Fact label="Last activity">
              <Ago time={issue.updated_at} />
            </Fact>
          </>
        ),
      };
    }
    case 'pull': {
      const { pull } = data;
      return {
        context: `${repositoryOf(pull.html_url)} #${String(pull.number)}`,
        title: pull.title,
        state: pull.merged_at
          ? 'Merged pull request'
          : pull.state === 'closed'
            ? 'Closed without merging'
            : pull.draft
              ? 'Draft pull request'
              : 'Open pull request',
        facts: (
          <>
            <Fact label="Files changed">{formatCount(pull.changed_files)}</Fact>
            <Fact label="Review requested from">
              {listNames(pull.requested_reviewers) ?? 'Nobody'}
            </Fact>
            <Fact label="Last activity">
              <Ago time={pull.updated_at} />
            </Fact>
          </>
        ),
      };
    }
    case 'profile': {
      const { profile } = data;
      return {
        context: `${profile.type === 'Organization' ? 'Organization' : 'Developer'} @${profile.login}`,
        title: profile.name ?? profile.login,
        description: profile.bio,
        facts: (
          <>
            <Fact label="Public repositories">
              {formatCount(profile.public_repos)}
            </Fact>
            <Fact label="Followers">{formatCompact(profile.followers)}</Fact>
            <Fact label="On GitHub since">
              <Day time={profile.created_at} />
            </Fact>
          </>
        ),
      };
    }
  }
}

export function PageHeading({ data }: { data: PageData }) {
  const { context, title, state, description } = summarizePage(data);
  const isProfile = data.kind === 'profile';
  return (
    <header className="flex items-start gap-3.5">
      {isProfile && (
        <img
          src={`${data.profile.avatar_url}&s=96`}
          alt=""
          className="mt-1 size-11 rounded-full bg-wash"
        />
      )}
      <div className="min-w-0">
        <p className="text-sm wrap-break-word text-muted">{context}</p>
        <h1 className="text-xl leading-snug font-semibold tracking-tight wrap-break-word">
          {title}
        </h1>
        {state && (
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full border-2 ${isOpen(data) ? 'border-accent bg-accent' : 'border-muted'}`}
            />
            {state}
          </p>
        )}
        {description && (
          <p className="mt-1.5 text-sm leading-relaxed text-pretty wrap-break-word text-muted">
            {description}
          </p>
        )}
      </div>
    </header>
  );
}

export function PageDetails({ data }: { data: PageData }) {
  return (
    <article className="@container">
      <PageHeading data={data} />
      {data.kind === 'repository' && <RepositoryDetails data={data} />}
      {data.kind === 'issue' && <IssueDetails data={data} />}
      {data.kind === 'pull' && <PullRequestDetails data={data} />}
      {data.kind === 'profile' && <ProfileDetails data={data} />}
    </article>
  );
}

function RepositoryDetails({ data }: { data: RepositoryData }) {
  const { repository, community, languages, openPullRequests } = data;
  const known = community !== null;
  return (
    <>
      <Section title="Activity">
        <Facts>
          {summarizePage(data).facts}
          <Fact label="Open pull requests">
            {openPullRequests === null ? (
              <Unavailable />
            ) : (
              formatCount(openPullRequests)
            )}
          </Fact>
          <Fact label="Stars">
            {formatCompact(repository.stargazers_count)}
          </Fact>
          <Fact label="Forks">{formatCompact(repository.forks_count)}</Fact>
          <Fact label="Created">
            <Day time={repository.created_at} />
          </Fact>
        </Facts>
      </Section>

      <Section title="Before you contribute">
        <Facts>
          {summarizePage(data).guide}
          <Fact label="License">
            {repository.license?.spdx_id === 'NOASSERTION'
              ? 'Not a standard license'
              : (repository.license?.spdx_id ??
                repository.license?.name ??
                'Not found')}
          </Fact>
          <Fact label="Code of conduct">
            <FileLink known={known} file={community?.code_of_conduct_file} />
          </Fact>
          <Fact label="Issue template">
            <FileLink known={known} file={community?.issue_template} />
          </Fact>
          <Fact label="Pull request template">
            <FileLink known={known} file={community?.pull_request_template} />
          </Fact>
        </Facts>
      </Section>

      <Section title="Languages">
        {languages === null ? (
          <p className="text-sm">
            <Unavailable />
          </p>
        ) : (
          <LanguageBar languages={languages} />
        )}
      </Section>

      {repository.topics.length > 0 && (
        <Section title="Topics">
          <p className="text-sm leading-relaxed text-muted">
            {repository.topics.join(', ')}
          </p>
        </Section>
      )}

      <Section title="Owner">
        <p className="flex items-center gap-2.5 text-sm">
          <img
            src={`${repository.owner.avatar_url}&s=48`}
            alt=""
            className="size-6 rounded-full bg-wash"
          />
          <TextLink href={repository.owner.html_url}>
            {repository.owner.login}
          </TextLink>
          <span className="text-muted">
            {repository.owner.type === 'Organization'
              ? 'Organization'
              : 'Personal account'}
          </span>
        </p>
      </Section>
    </>
  );
}

const SEGMENTS = [
  'bg-accent',
  'bg-ink/75',
  'bg-ink/50',
  'bg-ink/30',
  'bg-ink/15',
];

function LanguageBar({ languages }: { languages: Record<string, number> }) {
  const sorted = Object.entries(languages).sort(([, a], [, b]) => b - a);
  const total = sorted.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total === 0) {
    return <p className="text-sm text-muted">GitHub detected no languages.</p>;
  }
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4).reduce((sum, [, bytes]) => sum + bytes, 0);
  if (rest > 0) top.push(['Other', rest]);
  return (
    <>
      <div aria-hidden="true" className="flex h-1.5 gap-0.5">
        {top.map(([name, bytes], index) => (
          <div
            key={name}
            className={`min-w-1 rounded-full ${SEGMENTS[index] ?? ''}`}
            style={{ flexGrow: bytes }}
          />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {top.map(([name, bytes], index) => {
          const percent = (bytes / total) * 100;
          return (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${SEGMENTS[index] ?? ''}`}
              />
              {name}
              <span className="text-muted tabular-nums">
                {percent < 1 ? 'under 1' : Math.round(percent)}%
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const ASSOCIATIONS: Record<string, string> = {
  OWNER: 'owner',
  MEMBER: 'organization member',
  COLLABORATOR: 'collaborator',
  CONTRIBUTOR: 'past contributor',
  FIRST_TIME_CONTRIBUTOR: 'first contribution here',
  FIRST_TIMER: 'first contribution on GitHub',
};

function ConversationFacts({
  item,
}: {
  item: IssueData['issue'] | PullRequestData['pull'];
}) {
  const association = ASSOCIATIONS[item.author_association];
  return (
    <>
      <Fact label="Opened by">
        {item.user ? (
          <TextLink href={item.user.html_url}>{item.user.login}</TextLink>
        ) : (
          'Deleted account'
        )}
        {association && <span className="block text-muted">{association}</span>}
      </Fact>
      <Fact label="Opened">
        <Ago time={item.created_at} />
      </Fact>
      <Fact label="Milestone">{item.milestone?.title ?? 'None'}</Fact>
      <Fact label="Labels">
        {item.labels.filter(Boolean).join(', ') || 'None'}
      </Fact>
      {item.locked && <Fact label="Conversation">Locked</Fact>}
    </>
  );
}

function IssueDetails({ data }: { data: IssueData }) {
  const { issue } = data;
  return (
    <Section title="Status">
      <Facts>
        {summarizePage(data).facts}
        <ConversationFacts item={issue} />
        {issue.closed_at && (
          <Fact label="Closed">
            <Ago time={issue.closed_at} />
          </Fact>
        )}
      </Facts>
    </Section>
  );
}

function PullRequestDetails({ data }: { data: PullRequestData }) {
  const { pull } = data;
  const changed = pull.additions + pull.deletions;
  return (
    <>
      <Section title="Change">
        <p className="font-mono text-xs leading-relaxed wrap-anywhere text-muted">
          {pull.head.ref} <span aria-label="into">→</span> {pull.base.ref}
        </p>
        <p className="mt-2 text-sm tabular-nums">
          {formatCount(pull.additions)} added, {formatCount(pull.deletions)}{' '}
          removed
        </p>
        {changed > 0 && (
          <div aria-hidden="true" className="mt-2 flex h-1.5 gap-0.5">
            <div
              className="rounded-full bg-accent"
              style={{ flexGrow: pull.additions }}
            />
            <div
              className="rounded-full bg-ink/30"
              style={{ flexGrow: pull.deletions }}
            />
          </div>
        )}
      </Section>
      <Section title="Status">
        <Facts>
          {summarizePage(data).facts}
          <Fact label="Commits">{formatCount(pull.commits)}</Fact>
          <Fact label="Comments">{formatCount(pull.comments)}</Fact>
          <Fact label="Review comments">
            {formatCount(pull.review_comments)}
          </Fact>
          <Fact label="Assigned to">
            {listNames(pull.assignees) ?? 'Nobody'}
          </Fact>
          <ConversationFacts item={pull} />
          {pull.merged_at ? (
            <Fact label="Merged">
              <Ago time={pull.merged_at} />
            </Fact>
          ) : (
            pull.closed_at && (
              <Fact label="Closed">
                <Ago time={pull.closed_at} />
              </Fact>
            )
          )}
        </Facts>
      </Section>
    </>
  );
}

function ProfileDetails({ data }: { data: ProfileData }) {
  const { profile, repositories, activity } = data;
  return (
    <>
      <Section title="About">
        <Facts>
          {summarizePage(data).facts}
          <Fact label="Company">{profile.company ?? 'Not given'}</Fact>
          <Fact label="Location">{profile.location ?? 'Not given'}</Fact>
        </Facts>
      </Section>

      <Section title="Recent public activity">
        {activity === null ? (
          <p className="text-sm">
            <Unavailable />
          </p>
        ) : activity.since === null ? (
          <p className="text-sm text-muted">
            GitHub lists no recent public activity.
          </p>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted">
              The latest{' '}
              {activity.events === 1
                ? '1 event'
                : `${formatCount(activity.events)} events`}{' '}
              in{' '}
              {activity.repositories === 1
                ? '1 repository'
                : `${formatCount(activity.repositories)} repositories`}{' '}
              since <Day time={activity.since} />
            </p>
            <Facts>
              <Fact label="Pull requests opened">
                {activity.pullRequestsOpened}
              </Fact>
              <Fact label="Reviews">{activity.reviews}</Fact>
              <Fact label="Issues opened">{activity.issuesOpened}</Fact>
              <Fact label="Comments">{activity.comments}</Fact>
              <Fact label="Pushes">{activity.pushes}</Fact>
            </Facts>
          </>
        )}
      </Section>

      <Section title="Recently updated repositories">
        {repositories === null ? (
          <p className="text-sm">
            <Unavailable />
          </p>
        ) : repositories.length === 0 ? (
          <p className="text-sm text-muted">No public repositories.</p>
        ) : (
          <ul className="text-sm">
            {repositories.map((repository) => (
              <li
                key={repository.full_name}
                className="border-t border-line py-2"
              >
                <TextLink href={repository.html_url}>
                  {repository.full_name.split('/')[1]}
                </TextLink>
                {repository.fork && <span className="text-muted"> (fork)</span>}
                {repository.description && (
                  <p className="mt-0.5 line-clamp-2 text-muted">
                    {repository.description}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function FileLink({
  known,
  file,
}: {
  known: boolean;
  file: { html_url: string | null } | null | undefined;
}) {
  if (!known) return <Unavailable />;
  if (!file) return 'Not found';
  return file.html_url ? (
    <TextLink href={file.html_url}>Read</TextLink>
  ) : (
    'Provided'
  );
}

const isOpen = (data: PageData) =>
  (data.kind === 'issue' && data.issue.state === 'open') ||
  (data.kind === 'pull' && data.pull.state === 'open');

const listNames = (people: { login: string }[]) =>
  people.map(({ login }) => login).join(', ') || null;

const repositoryOf = (url: string) =>
  new URL(url).pathname.split('/').slice(1, 3).join('/');
