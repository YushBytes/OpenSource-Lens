import type { ReactNode } from 'react';
import type {
  IssueData,
  PageData,
  ProfileData,
  PullRequestData,
  RepositoryData,
} from '@/lib/github/load';
import { NO_FILTERS, toParams } from '@/lib/github/search';
import { formatCompact, formatCount } from './format';
import {
  Ago,
  Day,
  Fact,
  Facts,
  LinkButton,
  Panel,
  Proportions,
  Section,
  TextLink,
  Unavailable,
} from './parts';
import { SaveButton } from './Repositories';
import {
  activityPath,
  issuePath,
  planPath,
  reviewPath,
  repositoryIssuesPath,
  researchPath,
  workspaceUrl,
} from './workspace/address';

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

export function PageHeading({
  data,
  children,
}: {
  data: PageData;
  children?: ReactNode;
}) {
  const { context, title, state, description } = summarizePage(data);
  const avatar =
    data.kind === 'profile'
      ? data.profile.avatar_url
      : data.kind === 'repository'
        ? data.repository.owner.avatar_url
        : null;
  return (
    <header className="p-4">
      <div className="flex items-start gap-3">
        {avatar && (
          <img
            src={`${avatar}&s=96`}
            alt=""
            className="size-10 rounded-xl bg-white"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] wrap-anywhere text-muted">{context}</p>
          <h1 className="text-lg leading-snug font-semibold tracking-tight wrap-anywhere">
            {title}
          </h1>
        </div>
      </div>
      {state && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-sunken px-2 py-1 text-xs font-medium shadow-field">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${isOpen(data) ? 'bg-mint' : 'border-[1.5px] border-muted'}`}
          />
          {state}
        </p>
      )}
      {description && (
        <p className="mt-2 text-[13px] leading-relaxed text-pretty wrap-anywhere text-muted">
          {description}
        </p>
      )}
      {children}
    </header>
  );
}

/** What someone can do next with this repository. */
function RepositoryActions({ data }: { data: RepositoryData }) {
  const { repository } = data;
  const { language, topics } = repository;
  return (
    <div className="mt-3.5 flex flex-wrap gap-2">
      {repository.has_issues && !repository.archived && (
        <LinkButton
          look="primary"
          href={workspaceUrl(repositoryIssuesPath(repository.full_name))}
          target="_blank"
        >
          Find a first issue
        </LinkButton>
      )}
      <SaveButton repository={repository} labelled />
      <LinkButton
        href={workspaceUrl(researchPath(repository.full_name))}
        target="_blank"
      >
        Research
      </LinkButton>
      {(language ?? topics[0]) && (
        <LinkButton
          href={similarTo(language, topics[0])}
          target="_blank"
          rel="noreferrer"
        >
          Find similar
        </LinkButton>
      )}
    </div>
  );
}

export const similarTo = (language: string | null, topic?: string) =>
  workspaceUrl(
    `/search?${toParams({
      ...NO_FILTERS,
      languages: language ? [language] : [],
      topics: topic ? [topic] : [],
    }).toString()}`,
  );

export function PageDetails({ data }: { data: PageData }) {
  return (
    <article className="@container space-y-3">
      <Panel>
        <PageHeading data={data}>
          {data.kind === 'repository' && <RepositoryActions data={data} />}
          {data.kind === 'profile' && data.profile.type === 'User' && (
            <LinkButton
              look="primary"
              className="mt-3.5"
              href={workspaceUrl(activityPath(data.profile.login))}
              target="_blank"
            >
              Public contributions
            </LinkButton>
          )}
          {data.kind === 'pull' && (
            <LinkButton
              look="primary"
              className="mt-3.5"
              href={workspaceUrl(
                reviewPath(repositoryOf(data.pull.html_url), data.pull.number),
              )}
              target="_blank"
            >
              Review this change
            </LinkButton>
          )}
          {data.kind === 'issue' && (
            <div className="mt-3.5 flex flex-wrap gap-2">
              <LinkButton
                look="primary"
                href={workspaceUrl(
                  issuePath(
                    repositoryOf(data.issue.html_url),
                    data.issue.number,
                  ),
                )}
                target="_blank"
              >
                Should I take this?
              </LinkButton>
              <LinkButton
                href={workspaceUrl(
                  planPath(
                    repositoryOf(data.issue.html_url),
                    data.issue.number,
                  ),
                )}
                target="_blank"
              >
                Plan the work
              </LinkButton>
            </div>
          )}
        </PageHeading>
      </Panel>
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
          <Fact label="License">{licenseText(repository.license)}</Fact>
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

      <LanguageSection languages={languages} />
      <TopicSection topics={repository.topics} />

      <Section title="Owner">
        <p className="flex items-center gap-2.5 text-[13px]">
          <img
            src={`${repository.owner.avatar_url}&s=48`}
            alt=""
            className="size-6 rounded-full bg-sunken"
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

export function LanguageSection({
  languages,
}: {
  languages: RepositoryData['languages'];
}) {
  return (
    <Section title="Languages">
      {languages === null ? (
        <p className="text-[13px]">
          <Unavailable />
        </p>
      ) : Object.keys(languages).length === 0 ? (
        <p className="text-[13px] text-muted">GitHub detected no languages.</p>
      ) : (
        <Proportions parts={Object.entries(languages)} />
      )}
    </Section>
  );
}

export function TopicSection({ topics }: { topics: string[] }) {
  if (topics.length === 0) return null;
  return (
    <Section title="Topics">
      <ul className="flex flex-wrap gap-1.5">
        {topics.map((topic) => (
          <li key={topic}>
            <a
              href={similarTo(null, topic)}
              target="_blank"
              rel="noreferrer"
              className="block rounded-lg bg-sunken px-2 py-1 text-xs font-medium wrap-anywhere shadow-field transition-colors duration-150 hover:bg-raised"
            >
              {topic}
            </a>
          </li>
        ))}
      </ul>
    </Section>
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
        <p className="mt-2 text-[13px] tabular-nums">
          {formatCount(pull.additions)} added, {formatCount(pull.deletions)}{' '}
          removed
        </p>
        {changed > 0 && (
          <div aria-hidden="true" className="mt-2 flex h-3 gap-0.5">
            <div
              className="min-w-1 rounded-[3px] bg-mint"
              style={{ flexGrow: pull.additions }}
            />
            <div
              className="min-w-1 rounded-[3px] bg-rose"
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
          <p className="text-[13px]">
            <Unavailable />
          </p>
        ) : activity.since === null ? (
          <p className="text-[13px] text-muted">
            GitHub lists no recent public activity.
          </p>
        ) : (
          <>
            <p className="mb-2 text-[13px] text-muted">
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
          <p className="text-[13px]">
            <Unavailable />
          </p>
        ) : repositories.length === 0 ? (
          <p className="text-[13px] text-muted">No public repositories.</p>
        ) : (
          <ul className="text-[13px]">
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

export function FileLink({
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

export const licenseText = (
  license: RepositoryData['repository']['license'],
) =>
  license?.spdx_id === 'NOASSERTION'
    ? 'Other, not recognized by GitHub'
    : (license?.spdx_id ?? license?.name ?? 'Not found');

const isOpen = (data: PageData) =>
  (data.kind === 'issue' && data.issue.state === 'open') ||
  (data.kind === 'pull' && data.pull.state === 'open');

const listNames = (people: { login: string }[]) =>
  people.map(({ login }) => login).join(', ') || null;

export const repositoryOf = (url: string) =>
  new URL(url).pathname.split('/').slice(1, 3).join('/');
