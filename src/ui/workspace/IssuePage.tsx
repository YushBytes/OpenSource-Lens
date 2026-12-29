import { Bookmark, Check, CircleHelp, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { activityGap, type IssueBrief } from '@/lib/github/issues';
import { readMarkdown } from '@/lib/markdown';
import { difficultyLabel, helpLabels } from '@/lib/match';
import { explainError, formatCount } from '../format';
import { useRequest } from '../hooks';
import { useLibrary } from '../library';
import { WatchButton } from '../WatchButton';
import {
  Ago,
  Button,
  DocumentText,
  EmptyState,
  ErrorNotice,
  Fact,
  Facts,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Section,
  TextButton,
  TextLink,
  Unavailable,
} from '../parts';
import { PageHeading, repositoryOf } from '../PageDetails';
import { OfferText, PullLink } from './IssueActivity';
import { planPath, repositoryIssuesPath, researchPath } from './address';
import { parseRepository, Requirements } from './ResearchPage';

export function IssuePage({ scope, query }: { scope: string; query: string }) {
  const params = new URLSearchParams(query);
  const name = parseRepository(params.get('name') ?? '');
  const number = Number(params.get('number'));
  if (!name || !Number.isInteger(number) || number < 1) {
    return (
      <Panel>
        <EmptyState
          title="Choose an issue first"
          action={<LinkButton href="#/issues">Find issues</LinkButton>}
        >
          This page describes one issue and what taking it on would mean.
        </EmptyState>
      </Panel>
    );
  }
  return <Loaded key={query} scope={scope} name={name} number={number} />;
}

function Loaded({
  scope,
  name,
  number,
}: {
  scope: string;
  name: string;
  number: number;
}) {
  const [owner = '', repo = ''] = name.split('/');
  const { state, refresh } = useRequest<{
    type: 'issue.load';
    owner: string;
    repo: string;
    number: number;
    force: boolean;
  }>({ type: 'issue.load', owner, repo, number }, scope);
  if (state.status === 'loading') {
    return (
      <Panel>
        <Loading label="Reading the issue" rows={5} />
      </Panel>
    );
  }
  if (state.status === 'error') {
    return (
      <Panel className="space-y-3 p-5">
        <h2 className="text-base font-semibold wrap-anywhere">
          {name} #{number}
        </h2>
        <ErrorNotice error={state.error} />
        {state.error.code !== 'not_found' && (
          <Button onClick={refresh}>Try again</Button>
        )}
      </Panel>
    );
  }
  return (
    <Brief
      brief={state.value}
      refreshing={state.refreshing}
      onRefresh={refresh}
    />
  );
}

function Brief({
  brief,
  refreshing,
  onRefresh,
}: {
  brief: IssueBrief;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { issue, stale, fetchedAt } = brief;
  const repository = repositoryOf(issue.html_url);
  const { library, markIssue } = useLibrary();
  const saved = library?.issues.some(
    (i) => i.issue.id === issue.id && i.mark === 'saved',
  );
  return (
    <div className="space-y-4">
      {stale && (
        <Notice title="Showing a saved copy">
          {explainError(stale).title}. {explainError(stale).advice}
        </Notice>
      )}
      <Panel>
        <PageHeading data={{ kind: 'issue', issue }}>
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <LinkButton
              look="primary"
              href={issue.html_url}
              target="_blank"
              rel="noreferrer"
            >
              Open on GitHub
            </LinkButton>
            <Button
              aria-pressed={saved ?? false}
              disabled={!library}
              onClick={() => {
                markIssue({ issue, repository }, saved ? null : 'saved');
              }}
            >
              <Bookmark
                aria-hidden="true"
                className={`size-4 ${saved ? 'fill-current' : ''}`}
              />
              {saved ? 'Saved' : 'Save'}
            </Button>
            <WatchButton
              target={{
                kind: 'issue',
                name: repository,
                number: issue.number,
                title: issue.title,
              }}
            />
            <LinkButton href={`#${planPath(repository, issue.number)}`}>
              Plan the work
            </LinkButton>
            <LinkButton href={`#${researchPath(repository)}`}>
              Research {repository.split('/')[1]}
            </LinkButton>
            <LinkButton
              look="quiet"
              href={`#${repositoryIssuesPath(repository)}`}
            >
              More issues here
            </LinkButton>
            <p className="ml-auto text-xs text-muted">
              Read from GitHub <Ago time={fetchedAt} />.{' '}
              <TextButton onClick={onRefresh} disabled={refreshing}>
                {refreshing ? 'Refreshing' : 'Refresh'}
              </TextButton>
            </p>
          </div>
        </PageHeading>
      </Panel>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-4">
          <Description brief={brief} />
        </div>
        <div className="@container min-w-0 space-y-4">
          <Availability brief={brief} />
          <Guide guide={brief.guide} />
          <About brief={brief} />
        </div>
      </div>
    </div>
  );
}

const PREVIEW = 30;

function Description({ brief }: { brief: IssueBrief }) {
  const { issue } = brief;
  const [all, setAll] = useState(false);
  const blocks = readMarkdown(issue.body ?? '');
  return (
    <Section
      title="What it says"
      aside={
        <span className="text-xs text-muted">
          Shown as text, without images
        </span>
      }
    >
      {blocks.length === 0 ? (
        <p className="text-[13px] text-muted">
          The author gave no description.
        </p>
      ) : (
        <>
          <DocumentText blocks={all ? blocks : blocks.slice(0, PREVIEW)} />
          {!all && blocks.length > PREVIEW && (
            <Button
              className="mt-4"
              onClick={() => {
                setAll(true);
              }}
            >
              Show the rest
            </Button>
          )}
        </>
      )}
    </Section>
  );
}

type Verdict = 'good' | 'caution' | 'unknown';

/**
 * Facts that decide whether to start, each from GitHub. Being assigned, an offer in a comment and
 * a linked pull request are different things, so each has its own line. A line is marked as fine
 * only when everything it depends on was read.
 */
function Availability({ brief }: { brief: IssueBrief }) {
  const { issue, history, repository } = brief;
  const activity = typeof history === 'string' ? null : history;
  const gap = activity && activityGap(activity, issue);
  const nothing: Verdict = !activity || gap ? 'unknown' : 'good';
  const inWhatWasRead = gap ? ' in what was read' : '';
  const active = activity?.pulls.some((p) => p.state !== 'closed') ?? false;
  const help = helpLabels(issue.labels);
  const name = repositoryOf(issue.html_url);
  return (
    <Section title="Is it free to take?">
      <ul className="text-[13px] leading-relaxed">
        <Line verdict={issue.state === 'open' ? 'good' : 'caution'}>
          {issue.state === 'open' ? 'Still open' : 'Already closed'}
          {repository?.archived &&
            ', but the repository is archived and accepts no changes'}
        </Line>
        <Line verdict={issue.assignees.length === 0 ? 'good' : 'caution'}>
          {issue.assignees.length === 0 ? (
            <>
              No assignee on GitHub
              <span className="block text-muted">
                Many projects never assign anyone, so look at the next two lines
                too.
              </span>
            </>
          ) : (
            `Assigned to ${issue.assignees.map((a) => a.login).join(', ')}`
          )}
        </Line>
        <Line verdict={activity?.offer ? 'caution' : nothing}>
          {!activity ? (
            <>
              Offers in comments: <Unavailable />
            </>
          ) : activity.offer ? (
            <OfferText activity={activity} />
          ) : (
            `No comment was recognized as an offer${inWhatWasRead}`
          )}
        </Line>
        <Line verdict={active ? 'caution' : nothing}>
          {!activity ? (
            <>
              Linked pull requests: <Unavailable />
            </>
          ) : activity.pulls.length === 0 ? (
            `No pull request mentions it${inWhatWasRead}`
          ) : (
            <>
              Mentioned by{' '}
              {activity.pulls.length === 1
                ? 'a pull request'
                : `${formatCount(activity.pulls.length)} pull requests`}
              <ul className="space-y-1 text-muted">
                {activity.pulls.slice(0, 4).map((pull) => (
                  <li key={pull.url} className="wrap-anywhere">
                    <PullLink pull={pull} repository={name} />
                  </li>
                ))}
                {activity.pulls.length > 4 && (
                  <li>and {formatCount(activity.pulls.length - 4)} more</li>
                )}
              </ul>
              <span className="block text-muted">
                A mention does not show that a pull request covers the whole
                issue.
              </span>
            </>
          )}
        </Line>
        <Line verdict={help.length > 0 ? 'good' : 'unknown'}>
          {help.length > 0
            ? `The project labeled it “${help.join('”, “')}”`
            : 'No label asks for outside help'}
        </Line>
        {issue.locked && (
          <Line verdict="caution">The conversation is locked</Line>
        )}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-pretty text-muted">
        {activity ? (
          <>
            Comments and links read <Ago time={activity.fetchedAt} />,{' '}
            {activity.events === 1
              ? '1 event'
              : `${formatCount(activity.events)} events`}
            . {gap}{' '}
          </>
        ) : (
          'Comments and links could not be read. Refresh to try again. '
        )}
        An offer is recognized by its words, so read the conversation too. A
        free issue is not a promise that a change will be accepted. Say on the
        issue that you want to work on it before you start.
      </p>
    </Section>
  );
}

function Line({
  verdict,
  children,
}: {
  verdict: Verdict;
  children: ReactNode;
}) {
  const Icon = { good: Check, caution: TriangleAlert, unknown: CircleHelp }[
    verdict
  ];
  const name = { good: '', caution: 'Check this: ', unknown: 'Not known: ' }[
    verdict
  ];
  return (
    <li className="flex items-start gap-2.5 border-t border-line py-2.5">
      <span
        aria-hidden="true"
        className={`mt-px grid size-5 shrink-0 place-items-center rounded-md ${verdict === 'good' ? 'bg-action text-on-action' : 'bg-sunken shadow-field'}`}
      >
        <Icon className="size-3" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 flex-1">
        <span className="sr-only">{name}</span>
        {children}
      </div>
    </li>
  );
}

export function Guide({ guide }: { guide: IssueBrief['guide'] }) {
  return (
    <Section
      title="What the project asks for"
      aside={
        typeof guide !== 'string' && (
          <span className="text-xs">
            <TextLink href={guide.url}>{guide.path}</TextLink>
          </span>
        )
      }
    >
      {guide === 'unavailable' ? (
        <p className="text-[13px]">
          <Unavailable />
        </p>
      ) : guide === 'none' ? (
        <p className="text-[13px] leading-relaxed text-muted">
          GitHub found no contributing guide. Look at recent pull requests for
          the project’s habits.
        </p>
      ) : (
        <div className="-ml-7.5 text-[13px]">
          <Requirements guide={guide} />
        </div>
      )}
    </Section>
  );
}

function About({ brief }: { brief: IssueBrief }) {
  const { issue, history } = brief;
  return (
    <Section title="Facts">
      <Facts>
        <Fact label="Difficulty">
          {difficultyLabel(issue.labels) ?? 'Not stated'}
        </Fact>
        <Fact label="Opened">
          <Ago time={issue.created_at} />
        </Fact>
        <Fact label="Last activity">
          <Ago time={issue.updated_at} />
        </Fact>
        <Fact label="Comments">{formatCount(issue.comments)}</Fact>
        <Fact label="Last team comment">
          {typeof history === 'string' ? (
            <Unavailable />
          ) : history.team ? (
            <Ago time={history.team.at} />
          ) : history.read === 'all' ? (
            'None'
          ) : (
            'None in what was read'
          )}
        </Fact>
        <Fact label="Milestone">{issue.milestone?.title ?? 'None'}</Fact>
        <Fact label="Labels">
          {issue.labels.filter(Boolean).join(', ') || 'None'}
        </Fact>
      </Facts>
    </Section>
  );
}
