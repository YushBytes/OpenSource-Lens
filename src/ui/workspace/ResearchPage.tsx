import { Check, CircleHelp, Minus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { LensError } from '@/lib/errors';
import type { Part, Research } from '@/lib/github/research';
import { parseGitHubUrl } from '@/lib/page';
import { explainError, formatCount } from '../format';
import { navigate, useRequest } from '../hooks';
import { useLibrary } from '../library';
import {
  LanguageSection,
  licenseText,
  PageHeading,
  TopicSection,
} from '../PageDetails';
import {
  Ago,
  Button,
  Day,
  EmptyState,
  ErrorNotice,
  Fact,
  Facts,
  FIELD,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Proportions,
  Section,
  TextButton,
  TextLink,
  Unavailable,
  WeekBars,
} from '../parts';
import { SaveButton } from '../Repositories';
import { WatchButton } from '../WatchButton';
import { issuePath, repositoryIssuesPath, researchPath } from './address';

/** Accepts a full address or `owner/name`. */
export function parseRepository(text: string): string | null {
  const page = parseGitHubUrl(
    /^https?:/i.test(text.trim())
      ? text.trim()
      : `https://github.com/${text.trim()}`,
  );
  return page && page !== 'unsupported' && 'repo' in page
    ? `${page.owner}/${page.repo}`
    : null;
}

export function ResearchPage({
  scope,
  query,
}: {
  scope: string;
  query: string;
}) {
  const name = parseRepository(new URLSearchParams(query).get('name') ?? '');
  return name ? <Loaded key={name} scope={scope} name={name} /> : <Choose />;
}

function Choose() {
  const { library } = useLibrary();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const saved = library?.saved.slice(0, 8) ?? [];
  return (
    <Panel className="max-w-2xl p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">
        Choose a repository
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-pretty text-muted">
        See what it is, how active it is and what it asks of contributors, with
        a link to the source of every statement.
      </p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const name = parseRepository(text);
          setInvalid(!name);
          if (name) navigate(researchPath(name));
        }}
      >
        <input
          aria-label="Repository"
          aria-invalid={invalid}
          placeholder="owner/name or a GitHub address"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setInvalid(false);
          }}
          className={`${FIELD} min-h-10 px-3`}
        />
        <Button type="submit" look="primary" size="md">
          Research
        </Button>
      </form>
      {invalid && (
        <p role="alert" className="mt-1.5 text-xs">
          Write it like octocat/hello-world.
        </p>
      )}
      {saved.length > 0 && (
        <>
          <h3 className="mt-5 mb-1.5 text-[13px] font-semibold">
            Or one you saved
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {saved.map(({ repository }) => (
              <li key={repository.id}>
                <LinkButton href={`#${researchPath(repository.full_name)}`}>
                  {repository.full_name}
                </LinkButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function Loaded({ scope, name }: { scope: string; name: string }) {
  const [owner = '', repo = ''] = name.split('/');
  const { state, refresh } = useRequest<{
    type: 'repository.research';
    owner: string;
    repo: string;
    force: boolean;
  }>({ type: 'repository.research', owner, repo }, scope);
  if (state.status === 'loading') {
    return (
      <Panel>
        <Loading label="Reading the repository" rows={6} />
      </Panel>
    );
  }
  if (state.status === 'error') {
    return <Failed error={state.error} name={name} onRetry={refresh} />;
  }
  return (
    <Report
      data={state.value}
      refreshing={state.refreshing}
      onRefresh={refresh}
    />
  );
}

function Failed({
  error,
  name,
  onRetry,
}: {
  error: LensError;
  name: string;
  onRetry: () => void;
}) {
  return (
    <Panel className="space-y-3 p-5">
      <h2 className="text-base font-semibold wrap-anywhere">{name}</h2>
      <ErrorNotice error={error} />
      <div className="flex gap-2">
        {error.code !== 'not_found' && (
          <Button onClick={onRetry}>Try again</Button>
        )}
        <LinkButton href="#/repo">Choose another</LinkButton>
      </div>
    </Panel>
  );
}

const atLine = (url: string, line: number) => `${url}?plain=1#L${String(line)}`;

function Report({
  data,
  refreshing,
  onRefresh,
}: {
  data: Research;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { repository, languages } = data.page;
  const empty = data.readme === 'none' && repository.size === 0;
  return (
    <div className="space-y-4">
      {data.stale && (
        <Notice title="Showing a saved copy">
          {explainError(data.stale).title}. {explainError(data.stale).advice}
        </Notice>
      )}
      {data.renamedFrom && (
        <Notice title={`${data.renamedFrom} has moved`}>
          GitHub now calls it {repository.full_name}. Everything below comes
          from there.
        </Notice>
      )}
      <Panel>
        <PageHeading data={data.page}>
          {repository.fork && (
            <p className="mt-2 text-[13px] text-muted">
              A fork{' '}
              {repository.parent && (
                <>
                  of{' '}
                  <a
                    href={`#${researchPath(repository.parent.full_name)}`}
                    className="font-medium text-ink underline underline-offset-[3px]"
                  >
                    {repository.parent.full_name}
                  </a>
                </>
              )}
              . Contributions usually belong in the original.
            </p>
          )}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <LinkButton
              look="primary"
              href={repository.html_url}
              target="_blank"
              rel="noreferrer"
            >
              Open on GitHub
            </LinkButton>
            <SaveButton repository={repository} labelled />
            <WatchButton
              target={{
                kind: 'repository',
                name: repository.full_name,
                number: null,
                title: repository.full_name,
              }}
            />
            {repository.has_issues && !repository.archived && (
              <LinkButton
                href={`#${repositoryIssuesPath(repository.full_name)}`}
              >
                Find an issue
              </LinkButton>
            )}
            <p className="ml-auto text-xs text-muted">
              Read from GitHub <Ago time={data.fetchedAt} />.{' '}
              <TextButton onClick={onRefresh} disabled={refreshing}>
                {refreshing ? 'Refreshing' : 'Refresh'}
              </TextButton>
            </p>
          </div>
        </PageHeading>
      </Panel>
      {empty ? (
        <Panel>
          <EmptyState title="This repository is empty">
            GitHub has no files, README or history for it yet.
          </EmptyState>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="@container min-w-0 space-y-4">
            <Purpose readme={data.readme} />
            <Checklist data={data} />
            <Activity data={data} />
            <PullRequests data={data} />
          </div>
          <div className="@container min-w-0 space-y-4">
            <Starters data={data} />
            <AtAGlance data={data} />
            <LanguageSection languages={languages} />
            <TopicSection topics={repository.topics} />
          </div>
        </div>
      )}
    </div>
  );
}

function Purpose({ readme }: { readme: Research['readme'] }) {
  if (typeof readme === 'string') {
    return (
      <Section title="In its own words">
        <Missing part={readme}>This repository has no README.</Missing>
      </Section>
    );
  }
  return (
    <Section
      title="In its own words"
      aside={<Source url={readme.url}>{readme.path}</Source>}
    >
      {readme.unread ? (
        <p className="text-[13px] text-muted">
          The README is too large to show here.
        </p>
      ) : readme.introduction.length === 0 ? (
        <p className="text-[13px] text-muted">
          The README has no opening text that can be quoted.
        </p>
      ) : (
        <blockquote className="max-w-prose space-y-2.5 text-sm leading-relaxed text-pretty wrap-anywhere">
          {readme.introduction.map(({ text, line }) => (
            <p key={line}>
              {text} <LineLink url={readme.url} line={line} />
            </p>
          ))}
        </blockquote>
      )}
      {readme.outline.length > 0 && (
        <>
          <h3 className="mt-4 mb-1.5 text-[13px] text-muted">
            Sections of the README
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {readme.outline.map(({ text, line }) => (
              <li key={line}>
                <a
                  href={atLine(readme.url, line)}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-lg bg-sunken px-2 py-1 text-xs font-medium wrap-anywhere shadow-field transition-colors duration-150 hover:bg-raised"
                >
                  {text}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

type State = 'yes' | 'no' | 'unknown';

/** What to read and do before contributing. Each line links to where it was found. */
function Checklist({ data }: { data: Research }) {
  const { community, repository } = data.page;
  const { contributing, setup } = data;
  const entry = (name: string) =>
    typeof setup === 'string'
      ? undefined
      : setup.find((file) => file.name.toLowerCase().startsWith(name));
  const known = (file: unknown): State =>
    file ? 'yes' : community === null ? 'unknown' : 'no';
  const inSetup = (file: unknown): State =>
    file ? 'yes' : setup === 'unavailable' ? 'unknown' : 'no';
  const issueForms = community?.issue_template ?? entry('issue_template');
  const checks = entry('workflows');
  return (
    <Section title="Before you contribute">
      <ul className="text-[13px]">
        <Item
          state={known(community?.contributing)}
          name="Contributing guide"
          url={community?.contributing?.html_url}
        >
          {typeof contributing !== 'string' && (
            <Requirements guide={contributing} />
          )}
        </Item>
        <Item
          state={known(community?.code_of_conduct_file)}
          name="Code of conduct"
          url={community?.code_of_conduct_file?.html_url}
        />
        <Item
          state={known(community?.pull_request_template)}
          name="Pull request template"
          url={community?.pull_request_template?.html_url}
        />
        <Item
          state={
            issueForms
              ? 'yes'
              : community === null || setup === 'unavailable'
                ? 'unknown'
                : 'no'
          }
          name="Issue template"
          url={issueForms?.html_url}
        />
        <Item
          state={inSetup(checks)}
          name="Automated checks on GitHub"
          url={checks?.html_url}
        />
        <Item
          state={repository.license ? 'yes' : 'no'}
          name={
            repository.license
              ? `License: ${licenseText(repository.license)}`
              : 'License'
          }
        />
      </ul>
    </Section>
  );
}

function Item({
  state,
  name,
  url,
  children,
}: {
  state: State;
  name: string;
  url?: string | null | undefined;
  children?: ReactNode;
}) {
  const Icon = { yes: Check, no: Minus, unknown: CircleHelp }[state];
  return (
    <li className="border-t border-line py-2.5">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`grid size-5 shrink-0 place-items-center rounded-md ${state === 'yes' ? 'bg-action text-on-action' : 'bg-sunken text-muted shadow-field'}`}
        >
          <Icon className="size-3" strokeWidth={2.5} />
        </span>
        <span className="font-medium">{name}</span>
        <span className="ml-auto text-muted">
          {state === 'unknown' ? (
            <Unavailable />
          ) : state === 'no' ? (
            'Not found'
          ) : url ? (
            <TextLink href={url} aria-label={`Read: ${name}`}>
              Read
            </TextLink>
          ) : (
            'Provided'
          )}
        </span>
      </div>
      {children}
    </li>
  );
}

export function Requirements({
  guide,
}: {
  guide: Exclude<Research['contributing'], string>;
}) {
  if (guide.unread || guide.requirements.length === 0) {
    return (
      <p className="mt-1.5 pl-7.5 text-muted">
        {guide.unread
          ? 'It is too large to read here.'
          : 'None of the usual requirements were recognized in it. Read it in full.'}
      </p>
    );
  }
  return (
    <>
      <p className="mt-1 pl-7.5 text-muted">
        Subjects found in it by keyword. Read it in full before you start.
      </p>
      <dl className="mt-2.5 ml-7.5 space-y-2.5 border-l-2 border-line pl-3.5">
        {guide.requirements.map(({ id, name, text, line }) => (
          <div key={id}>
            <dt className="font-medium">{name}</dt>
            <dd className="leading-relaxed wrap-anywhere text-muted">
              “{text}” <LineLink url={guide.url} line={line} />
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Activity({ data }: { data: Research }) {
  const { weeks, releases } = data;
  const { repository } = data.page;
  const total = Array.isArray(weeks) ? weeks.reduce((sum, n) => sum + n, 0) : 0;
  const recent = Array.isArray(weeks)
    ? weeks.slice(-4).reduce((sum, n) => sum + n, 0)
    : 0;
  return (
    <Section
      title="Activity in the past year"
      aside={
        <Source url={`${repository.html_url}/graphs/commit-activity`}>
          Commits
        </Source>
      }
    >
      {!Array.isArray(weeks) ? (
        <p className="text-[13px] text-muted">
          Unavailable. GitHub counts commits on request, so refresh in a moment.
        </p>
      ) : total === 0 ? (
        <p className="text-[13px] text-muted">
          No commits in the past 52 weeks.
        </p>
      ) : (
        <>
          <p className="mb-4 text-[13px] text-muted">
            <span className="font-semibold text-ink tabular-nums">
              {formatCount(total)}
            </span>{' '}
            commits in 52 weeks,{' '}
            <span className="font-semibold text-ink tabular-nums">
              {formatCount(recent)}
            </span>{' '}
            in the latest four
          </p>
          <WeekBars weeks={weeks} />
        </>
      )}
      <h3 className="mt-5 mb-1 text-sm font-semibold">Latest releases</h3>
      {typeof releases === 'string' || releases.length === 0 ? (
        <Missing part={typeof releases === 'string' ? releases : 'none'}>
          No releases are published on GitHub.
        </Missing>
      ) : (
        <ol className="text-[13px]">
          {releases.map((release) => (
            <li
              key={release.tag_name}
              className="flex items-baseline justify-between gap-4 border-t border-line py-1.75"
            >
              <span className="min-w-0 truncate">
                <TextLink href={release.html_url}>
                  {release.name?.trim() ? release.name : release.tag_name}
                </TextLink>
                {release.prerelease && (
                  <span className="text-muted"> pre-release</span>
                )}
              </span>
              <span className="shrink-0 text-muted">
                {release.published_at && <Ago time={release.published_at} />}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

const duration = (hours: number) =>
  hours < 1
    ? 'under an hour'
    : hours < 48
      ? `${String(Math.round(hours))} hours`
      : `${formatCount(Math.round(hours / 24))} days`;

function PullRequests({ data }: { data: Research }) {
  const { pulls } = data;
  const { repository } = data.page;
  return (
    <Section
      title="How recent pull requests ended"
      aside={
        <Source
          url={`${repository.html_url}/pulls?q=is%3Apr+is%3Aclosed+sort%3Aupdated-desc`}
        >
          Pull requests
        </Source>
      }
    >
      {typeof pulls === 'string' || pulls.closed === 0 ? (
        <Missing part={typeof pulls === 'string' ? pulls : 'none'}>
          {typeof pulls === 'string'
            ? 'GitHub shows no pull requests for this repository.'
            : 'No pull request has been closed here.'}
        </Missing>
      ) : (
        <>
          <p className="mb-3 text-[13px] leading-relaxed text-muted">
            {formatCount(pulls.merged)} of the {formatCount(pulls.closed)}{' '}
            closed pull requests with the latest updates were merged
            {pulls.since && (
              <>
                . They were closed since <Day time={pulls.since} />
              </>
            )}
            .
          </p>
          <Proportions
            parts={[
              ['Merged', pulls.merged],
              ['Closed without merging', pulls.closed - pulls.merged],
            ]}
          />
          <div className="mt-3">
            <Facts>
              <Fact label="From outside the team">
                {formatCount(pulls.outside.closed)}
              </Fact>
              <Fact label="Of those, merged">
                {formatCount(pulls.outside.merged)}
              </Fact>
              <Fact label="Typical time to merge">
                {pulls.medianHours === null
                  ? 'None merged'
                  : duration(pulls.medianHours)}
              </Fact>
            </Facts>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-pretty text-muted">
            Outside the team means GitHub does not show the author as owner,
            member or collaborator. Members can hide that, so the real number
            may be lower. Bots are not counted. Typical is the median.
          </p>
        </>
      )}
    </Section>
  );
}

function Starters({ data }: { data: Research }) {
  const { starters } = data;
  const { repository } = data.page;
  const list = `${repository.html_url}/issues`;
  return (
    <Section
      title="Marked for newcomers"
      aside={
        repository.has_issues && (
          <Source
            url={`${list}?q=${encodeURIComponent('is:issue is:open label:"good first issue","help wanted"')}`}
          >
            Issue search
          </Source>
        )
      }
    >
      {typeof starters === 'string' ? (
        <Missing part={starters}>Issues are turned off here.</Missing>
      ) : starters.total === 0 ? (
        <p className="text-[13px] leading-relaxed text-muted">
          No open issue has the label “good first issue” or “help wanted”. The
          project may use other labels.{' '}
          <TextLink href={list}>See all issues</TextLink>
        </p>
      ) : (
        <>
          <p className="mb-1.5 text-[13px] leading-relaxed text-muted">
            {formatCount(starters.total)} open with “good first issue” or “help
            wanted”. Someone may already be working on one: read it before you
            start.
          </p>
          <ul className="text-[13px]">
            {starters.issues.map((issue) => (
              <li key={issue.id} className="border-t border-line py-2">
                <a
                  href={`#${issuePath(repository.full_name, issue.number)}`}
                  className="rounded-sm font-medium wrap-anywhere hover:underline"
                >
                  {issue.title}
                </a>
                <p className="mt-0.5 text-xs text-muted">
                  {issue.assignees.length > 0 ? 'Assigned' : 'Not assigned'},
                  updated <Ago time={issue.updated_at} />
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function AtAGlance({ data }: { data: Research }) {
  const { repository, openPullRequests } = data.page;
  return (
    <Section title="Facts">
      <Facts>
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
            formatCount(
              Math.max(0, repository.open_issues_count - openPullRequests),
            )
          )}
        </Fact>
        <Fact label="Open pull requests">
          {openPullRequests === null ? (
            <Unavailable />
          ) : (
            formatCount(openPullRequests)
          )}
        </Fact>
        <Fact label="Default branch">
          <span className="font-mono text-xs">{repository.default_branch}</span>
        </Fact>
        <Fact label="Stars">{formatCount(repository.stargazers_count)}</Fact>
        <Fact label="Forks">{formatCount(repository.forks_count)}</Fact>
        <Fact label="Created">
          <Day time={repository.created_at} />
        </Fact>
      </Facts>
    </Section>
  );
}

function Missing({
  part,
  children,
}: {
  part: Part<never>;
  children: ReactNode;
}) {
  return (
    <p className="text-[13px] text-muted">
      {part === 'unavailable' && 'Unavailable. GitHub did not answer. '}
      {part === 'none' && children}
    </p>
  );
}

function Source({ url, children }: { url: string; children: ReactNode }) {
  return (
    <span className="min-w-0 truncate text-xs text-muted">
      Source: <TextLink href={url}>{children}</TextLink>
    </span>
  );
}

function LineLink({ url, line }: { url: string; line: number }) {
  return (
    <a
      href={atLine(url, line)}
      target="_blank"
      rel="noreferrer"
      className="rounded-sm text-xs whitespace-nowrap text-muted underline decoration-ink/25 underline-offset-[3px] hover:decoration-ink"
    >
      line {line}
    </a>
  );
}
