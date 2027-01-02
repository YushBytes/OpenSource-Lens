import { useState, type ReactNode } from 'react';
import { activityGap } from '@/lib/github/issues';
import type {
  CommandKind,
  FoundCommand,
  Plan,
  Source,
} from '@/lib/github/plan';
import type { Citation } from '@/lib/mentor';
import type { Question } from '@/lib/starting';
import { explainError, formatCount } from '../format';
import { useRequest } from '../hooks';
import {
  Ago,
  Button,
  EmptyState,
  ErrorNotice,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Section,
  TextButton,
  TextLink,
} from '../parts';
import { PageHeading, repositoryOf } from '../PageDetails';
import { issuePath } from './address';
import { countPulls } from './IssueActivity';
import { Guide } from './IssuePage';
import {
  atLine,
  Draft,
  Mentor,
  useMarked,
  useReveal,
  type Marked,
  type Target,
} from './mentor';
import { parseRepository } from './ResearchPage';

export function PlanPage({ scope, query }: { scope: string; query: string }) {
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
          This page collects what you need to start on one issue.
        </EmptyState>
      </Panel>
    );
  }
  const [owner = '', repo = ''] = name.split('/');
  return (
    <Loaded
      key={scope + query}
      scope={scope}
      target={{ owner, repo, number }}
    />
  );
}

function Loaded({ scope, target }: { scope: string; target: Target }) {
  const { state, refresh } = useRequest<{
    type: 'plan.load';
    owner: string;
    repo: string;
    number: number;
    force: boolean;
  }>({ type: 'plan.load', ...target }, scope);
  if (state.status === 'loading') {
    return (
      <Panel>
        <Loading label="Collecting the sources" rows={6} />
      </Panel>
    );
  }
  if (state.status === 'error') {
    return (
      <Panel className="space-y-3 p-5">
        <h2 className="text-base font-semibold wrap-anywhere">
          {target.owner}/{target.repo} #{target.number}
        </h2>
        <ErrorNotice error={state.error} />
        {state.error.code !== 'not_found' && (
          <Button onClick={refresh}>Try again</Button>
        )}
      </Panel>
    );
  }
  return (
    <Workbench
      // New sources make an earlier answer and its line numbers wrong.
      key={state.value.digest}
      plan={state.value}
      target={target}
      refreshing={state.refreshing}
      onRefresh={refresh}
    />
  );
}

function Workbench({
  plan,
  target,
  refreshing,
  onRefresh,
}: {
  plan: Plan;
  target: Target;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { brief } = plan;
  const [marked, show] = useMarked();
  const [draft, setDraft] = useState(() => draftPlan(plan));
  const rule =
    typeof brief.guide === 'string'
      ? undefined
      : brief.guide.requirements.find((r) => r.id === 'ai')?.text;
  return (
    <div className="space-y-4">
      {brief.stale && (
        <Notice title="Showing a saved copy">
          {explainError(brief.stale).title}. {explainError(brief.stale).advice}
        </Notice>
      )}
      <Panel>
        <PageHeading data={{ kind: 'issue', issue: brief.issue }}>
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <LinkButton
              href={`#${issuePath(repositoryOf(brief.issue.html_url), brief.issue.number)}`}
            >
              Is it free to take?
            </LinkButton>
            <LinkButton
              look="quiet"
              href={brief.issue.html_url}
              target="_blank"
              rel="noreferrer"
            >
              Open on GitHub
            </LinkButton>
            <p className="ml-auto text-xs text-muted">
              Read from GitHub <Ago time={brief.fetchedAt} />.{' '}
              <TextButton onClick={onRefresh} disabled={refreshing}>
                {refreshing ? 'Refreshing' : 'Refresh'}
              </TextButton>
            </p>
          </div>
        </PageHeading>
      </Panel>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <StartHere plan={plan} />
          <Request plan={plan} onShow={show} />
          <Questions questions={plan.questions} />
          <Draft title="Your plan" value={draft} onChange={setDraft} />
          <Mentor
            subject={{ about: 'issue', ...target }}
            sources={plan.sources}
            digest={plan.digest}
            rule={rule}
            labelOf={nameLines}
            onShow={show}
            onUseDraft={setDraft}
          />
        </div>
        <div className="@container min-w-0 space-y-4 lg:sticky lg:top-4">
          <Sources
            sources={plan.sources}
            omitted={plan.omitted}
            marked={marked}
          />
          <Guide guide={brief.guide} />
        </div>
      </div>
    </div>
  );
}

const nameLines = ({ first, last }: Citation, { title }: Source) =>
  `${title}, ${last > first ? `lines ${String(first)}–${String(last)}` : `line ${String(first)}`}`;

/** The first local steps in order. Every command and file says where it comes from. */
function StartHere({ plan }: { plan: Plan }) {
  const { brief, commands, files, related } = plan;
  const { issue, history } = brief;
  const of = (kind: CommandKind) => commands.filter((c) => c.kind === kind);
  const activity = typeof history === 'string' ? null : history;
  const open = activity ? countPulls(activity.pulls, 'open') : 0;
  const signs =
    activity &&
    [
      issue.state === 'closed' && 'the issue is already closed',
      issue.assignees.length > 0 && 'someone is assigned',
      activity.offered > 0 &&
        `${formatCount(activity.offered)} ${activity.offered === 1 ? 'person' : 'people'} may have offered`,
      open > 0 &&
        `${formatCount(open)} open ${open === 1 ? 'pull request mentions' : 'pull requests mention'} it`,
    ].filter(Boolean);
  const clones = of('setup').some((c) => c.text.startsWith('git clone'));
  const code = [
    ...files.map(({ path, url }) => ({
      path,
      url,
      reason: 'the issue names it',
    })),
    ...(related?.code ?? [])
      .filter(({ path }) => files.every((f) => f.path !== path))
      .map(({ path, words }) => ({
        path,
        url: fileUrl(plan, path),
        reason: `named like “${words.join(' ')}” in the issue`,
      })),
  ];
  return (
    <Section
      title="Start here"
      aside={<span className="text-xs text-muted">In this order</span>}
    >
      <ol className="text-[13px] leading-relaxed">
        <Step number={1} title="See who is on it">
          <p>
            {!signs
              ? 'Comments and linked pull requests could not be read, so this is not known.'
              : signs.length > 0
                ? `${sentence(signs.join(', '))}.`
                : `No assignee, offer or open pull request was found${activityGap(activity, issue) ? ' in what was read' : ''}.`}{' '}
            <a
              className="font-medium underline decoration-ink/25 underline-offset-[3px] hover:decoration-ink"
              href={`#${issuePath(repositoryOf(issue.html_url), issue.number)}`}
            >
              See the evidence
            </a>
            {signs?.length === 0
              ? '. Then say on the issue what you want to do.'
              : '. Ask on the issue before you start.'}
          </p>
        </Step>
        <Step number={2} title="Set up the project">
          <CommandList
            commands={of('setup')}
            missing="No setup command was recognized in the README or the contributing guide. Look in the repository for a development guide."
          />
          {clones && (
            <p className="mt-1.5 text-muted">
              To open a pull request later, clone your own fork instead.
            </p>
          )}
        </Step>
        <Step number={3} title="Run the tests before you change anything">
          <CommandList
            commands={of('check')}
            missing="No test command was recognized. Look at the automated checks in the repository’s .github/workflows folder."
          />
        </Step>
        <Step number={4} title="Try a small example">
          <CommandList
            commands={of('example')}
            missing="No example command was recognized. Look for one in the README, and note what the project does today."
          />
        </Step>
        <Step number={5} title="Find the code and its tests">
          {code.length > 0 ? (
            <ul className="space-y-1">
              {code.map(({ path, url, reason }) => (
                <li key={path} className="wrap-anywhere">
                  <span className="font-mono text-xs">
                    <TextLink href={url}>{path}</TextLink>
                  </span>{' '}
                  <span className="text-xs text-muted">{reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">
              {related
                ? 'No file is named like the words of the issue. Search the code for a message, option or function that it mentions.'
                : 'GitHub did not list the files. Search the code for a message, option or function that the issue mentions.'}
            </p>
          )}
          {related && (
            <div className="mt-1.5 text-muted">
              {related.tests.length > 0 ? (
                <ul className="space-y-1">
                  {related.tests.map((path) => (
                    <li key={path} className="wrap-anywhere">
                      <span className="font-mono text-xs text-ink">
                        <TextLink href={fileUrl(plan, path)}>{path}</TextLink>
                      </span>{' '}
                      <span className="text-xs">
                        {related.testCount === 1
                          ? 'the only test file found'
                          : `one of ${formatCount(related.testCount)} test files`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : related.testCount > 0 ? (
                `${formatCount(related.testCount)} test files exist, and none is named like the issue. Look for the one beside the code you change.`
              ) : (
                'No test file was recognized by its name.'
              )}
              {related.truncated &&
                ' GitHub listed only part of this large repository.'}
            </div>
          )}
        </Step>
      </ol>
      <p className="mt-1 border-t border-line pt-3 text-xs leading-relaxed text-muted">
        Read a command before you run it. Commands come from the project’s own
        documents, and nobody has run them here. Files are matched by name only,
        so another one may be the right place.
      </p>
    </Section>
  );
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const fileUrl = ({ related }: Plan, path: string) =>
  `${related?.url ?? ''}${path.split('/').map(encodeURIComponent).join('/')}`;

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3 border-t border-line py-3">
      <span
        aria-hidden="true"
        className="grid size-5 shrink-0 place-items-center rounded-md bg-sunken text-xs font-semibold tabular-nums shadow-field"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="mb-1 font-medium">{title}</h3>
        {children}
      </div>
    </li>
  );
}

const COMMANDS_SHOWN = 3;

function CommandList({
  commands,
  missing,
}: {
  commands: FoundCommand[];
  missing: string;
}) {
  if (commands.length === 0) return <p className="text-muted">{missing}</p>;
  const list = (part: FoundCommand[]) => (
    <ul className="space-y-1.5">
      {part.map(({ text, title, url, line }) => (
        <li
          key={text}
          className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
        >
          <code className="font-mono text-xs wrap-anywhere">{text}</code>
          <span className="text-xs text-muted">
            <TextLink href={atLine(url, line)}>
              {title}, line {line}
            </TextLink>
          </span>
        </li>
      ))}
    </ul>
  );
  const more = commands.slice(COMMANDS_SHOWN);
  return (
    <>
      {list(commands.slice(0, COMMANDS_SHOWN))}
      {more.length > 0 && (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-muted">
            {more.length} more
          </summary>
          <div className="mt-1.5">{list(more)}</div>
        </details>
      )}
    </>
  );
}

/** Quotations only. What the issue requires, what it proposes and what it says stay apart. */
function Request({
  plan,
  onShow,
}: {
  plan: Plan;
  onShow: (citation: Citation) => void;
}) {
  const { request, sources, brief } = plan;
  const groups = [
    ['Acceptance criteria, as written', request.criteria],
    ['Work it proposes', request.proposed],
    ['How it describes the work', request.summary],
  ] as const;
  // The first source starts with the title and an empty line.
  const cite = (line: number) => {
    const at = line + 2;
    const index = sources.findIndex(
      (s) =>
        s.url === brief.issue.html_url &&
        at >= s.start &&
        at < s.start + s.text.split('\n').length,
    );
    return index < 0 ? null : { source: index + 1, first: at, last: at };
  };
  return (
    <Section title="What the issue asks for">
      {groups.every(([, quotes]) => quotes.length === 0) ? (
        <p className="text-[13px] text-muted">
          The description has no text that can be quoted.
        </p>
      ) : (
        <div className="space-y-3.5 text-[13px] leading-relaxed">
          {request.criteria.length === 0 && (
            <p className="text-muted">
              No acceptance criteria were recognized. Ask before you rely on the
              text below.
            </p>
          )}
          {groups
            .filter(([, quotes]) => quotes.length > 0)
            .map(([name, quotes]) => (
              <div key={name}>
                <h3 className="font-medium">{name}</h3>
                <ul className="mt-1 list-disc space-y-1 pl-4 marker:text-muted">
                  {quotes.map(({ text, line }, index) => {
                    const citation = cite(line);
                    return (
                      <li key={index} className="wrap-anywhere">
                        {text}{' '}
                        <span className="text-xs text-muted">
                          {citation ? (
                            <TextButton
                              onClick={() => {
                                onShow(citation);
                              }}
                            >
                              line {citation.first}
                            </TextButton>
                          ) : (
                            <TextLink href={brief.issue.html_url}>
                              issue
                            </TextLink>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
        </div>
      )}
    </Section>
  );
}

function Questions({ questions }: { questions: Question[] }) {
  return (
    <Section title="Questions for the maintainer">
      {questions.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-muted">
          No open question was recognized. Ask about anything the issue leaves
          to you.
        </p>
      ) : (
        <ul className="space-y-2.5 text-[13px] leading-relaxed">
          {questions.map(({ text, reason, url }, index) => (
            <li key={index} className="wrap-anywhere">
              {text}
              <span className="block text-xs text-muted">
                {reason}{' '}
                {url && <TextLink href={url}>Read the comment</TextLink>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Suggested steps, made only from facts on this page. */
function draftPlan({ brief, commands, files, request, questions }: Plan) {
  const { issue, guide } = brief;
  const of = (kind: CommandKind) =>
    commands.filter((c) => c.kind === kind).map((c) => c.text);
  const [example] = of('example');
  const checks = of('check').slice(0, 3);
  const steps = [
    'Say on the issue what I want to do, and wait for a reply',
    ...questions.map((q) => `Ask: ${q.text}`),
    ...(typeof guide === 'string'
      ? ['Look at recent pull requests for the project’s habits']
      : [`Read ${guide.path}`]),
    'Set up the project',
    checks.length > 0
      ? `Run the tests before changing anything: ${checks.join(' or ')}`
      : 'Find out how to run the tests, and run them before changing anything',
    example
      ? `Run an example to see what happens today: ${example}`
      : 'See for myself what happens today',
    ...(files.length > 0
      ? [`Read ${files.map((f) => f.path).join(', ')}`]
      : ['Find the code that is responsible']),
    'Write a test for the new behavior and see it fail',
    'Make the smallest change that makes it pass',
    ...request.criteria.map((c) => `Check: ${c.text}`),
    'Run all the tests again',
    `Open a pull request that mentions #${String(issue.number)}`,
  ];
  return `Plan for “${issue.title}”\n\n${steps.map((s) => `- [ ] ${s}`).join('\n')}\n`;
}

function Sources({
  sources,
  omitted,
  marked,
}: {
  sources: Source[];
  omitted: string[];
  marked: Marked | null;
}) {
  return (
    <Section
      title="Sources"
      aside={
        <span className="text-xs text-muted">Shown as text, line by line</span>
      }
    >
      <div className="divide-y divide-line border-y border-line">
        {sources.map((source, index) => (
          <SourceText
            key={index}
            number={index + 1}
            source={source}
            marked={marked?.source === index + 1 ? marked : null}
          />
        ))}
      </div>
      {omitted.length > 0 && (
        <>
          <h3 className="mt-4 text-[13px] font-medium">Not included</h3>
          <ul className="mt-1 space-y-0.5 text-xs leading-relaxed wrap-anywhere text-muted">
            {omitted.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function SourceText({
  number,
  source,
  marked,
}: {
  number: number;
  source: Source;
  marked: Marked | null;
}) {
  const details = useReveal(marked);
  const lines = source.text.split('\n');
  return (
    <details ref={details} className="text-[13px]">
      <summary className="cursor-pointer py-2.5 wrap-anywhere">
        <span className="font-medium">
          {number}. {source.title}
        </span>{' '}
        <span className="text-xs text-muted">
          lines {source.start} to {source.start + lines.length - 1}
        </span>
      </summary>
      <p className="pb-2 text-xs">
        <TextLink
          href={source.lines ? atLine(source.url, source.start) : source.url}
        >
          Open on GitHub
        </TextLink>
      </p>
      <div
        tabIndex={0}
        role="region"
        aria-label={`Text of source ${String(number)}`}
        className="mb-3 max-h-96 overflow-y-auto rounded-control bg-sunken py-2 font-mono text-xs leading-relaxed shadow-field"
      >
        {lines.map((text, index) => {
          const at = source.start + index;
          const on = marked && at >= marked.first && at <= marked.last;
          return (
            <div
              key={at}
              className={`flex gap-3 px-3 ${on ? 'bg-ink/10' : ''}`}
            >
              <span
                aria-hidden="true"
                className="w-8 shrink-0 text-right text-muted tabular-nums select-none"
              >
                {at}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
                {on ? (
                  <mark className="bg-transparent text-ink">{text}</mark>
                ) : (
                  text
                )}
              </span>
            </div>
          );
        })}
      </div>
    </details>
  );
}
