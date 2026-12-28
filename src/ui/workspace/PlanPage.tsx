import { useState } from 'react';
import type { FoundCommand, Plan, Source } from '@/lib/github/plan';
import type { Citation } from '@/lib/mentor';
import { explainError } from '../format';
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
          <Mentor
            about="issue"
            target={target}
            sources={plan.sources}
            digest={plan.digest}
            rule={rule}
            labelOf={nameLines}
            onShow={show}
            onUseDraft={setDraft}
          />
          <Commands commands={plan.commands} />
          {plan.files.length > 0 && (
            <Section title="Files the issue names">
              <ul className="space-y-1.5 font-mono text-xs wrap-anywhere">
                {plan.files.map(({ path, url }) => (
                  <li key={path}>
                    <TextLink href={url}>{path}</TextLink>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Draft title="Your plan" value={draft} onChange={setDraft} />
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

function Commands({ commands }: { commands: FoundCommand[] }) {
  const groups = [
    ['Set up', commands.filter((c) => c.kind === 'setup')],
    ['Check your change', commands.filter((c) => c.kind === 'check')],
  ] as const;
  return (
    <Section title="Commands the project shows">
      {commands.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-muted">
          No command was recognized in the README or the contributing guide.
          Look in the repository for a development guide.
        </p>
      ) : (
        <div className="space-y-4 text-[13px]">
          {groups
            .filter(([, list]) => list.length > 0)
            .map(([name, list]) => (
              <div key={name}>
                <h3 className="font-medium">{name}</h3>
                <ul className="mt-1.5 space-y-1.5">
                  {list.map(({ text, title, url, line }) => (
                    <li
                      key={text}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                    >
                      <code className="font-mono text-xs wrap-anywhere">
                        {text}
                      </code>
                      <span className="text-xs text-muted">
                        <TextLink href={atLine(url, line)}>
                          {title}, line {line}
                        </TextLink>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          <p className="text-xs leading-relaxed text-muted">
            Read a command before you run it. It comes from the project, and
            nobody has checked it here.
          </p>
        </div>
      )}
    </Section>
  );
}

/** A starting point made only from facts on this page. */
function draftPlan({ brief, commands, files }: Plan): string {
  const { issue, guide } = brief;
  const checks = commands.filter((c) => c.kind === 'check').map((c) => c.text);
  const steps = [
    `Say on the issue that I want to work on it, and wait for a reply`,
    ...(typeof guide === 'string'
      ? ['Look at recent pull requests for the project’s habits']
      : [`Read ${guide.path}`]),
    'Set the project up and see the problem for myself',
    ...(files.length > 0
      ? [`Read ${files.map((f) => f.path).join(', ')}`]
      : ['Find the code that is responsible']),
    'Write a test that fails for this reason',
    'Make the smallest change that fixes it',
    ...(checks.length > 0
      ? [`Run ${checks.slice(0, 3).join(', ')}`]
      : ['Run the project’s tests']),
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
