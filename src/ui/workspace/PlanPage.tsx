import { Copy } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { LensError } from '@/lib/errors';
import type { FoundCommand, Plan, Source } from '@/lib/github/plan';
import {
  KEPT_DAYS,
  type Citation,
  type KeptAnswer,
  type MentorReply,
  type MentorStatus,
} from '@/lib/mentor';
import { send } from '@/lib/messages';
import { explainError, formatCount } from '../format';
import { useRequest } from '../hooks';
import {
  Ago,
  Button,
  EmptyState,
  ErrorNotice,
  FIELD,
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
import { parseRepository } from './ResearchPage';

interface Target {
  owner: string;
  repo: string;
  number: number;
}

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

/** Which lines are marked, and a counter so that choosing the same ones again scrolls again. */
interface Marked extends Citation {
  time: number;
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
  const [marked, setMarked] = useState<Marked | null>(null);
  const [draft, setDraft] = useState(() => draftPlan(plan));
  const show = useCallback((citation: Citation) => {
    setMarked({ ...citation, time: Date.now() });
  }, []);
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
            plan={plan}
            target={target}
            onShow={show}
            onUsePlan={setDraft}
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
          <Draft value={draft} onChange={setDraft} />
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

const atLine = (url: string, line: number) => `${url}?plain=1#L${String(line)}`;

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

function Draft({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Section
      title="Your plan"
      aside={
        <Button
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(value).then(() => {
              setCopied(true);
            });
          }}
        >
          <Copy aria-hidden="true" className="size-3.5" />
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </Button>
      }
    >
      <textarea
        aria-label="Your plan"
        value={value}
        rows={12}
        spellCheck={false}
        onChange={(event) => {
          setCopied(false);
          onChange(event.target.value);
        }}
        className={`${FIELD} block h-auto w-full resize-y px-3.5 py-2.5 text-[13px] leading-relaxed`}
      />
      <p className="mt-2 text-xs text-muted">
        Change it to fit. It is never posted for you, and it is gone when you
        leave this page.
      </p>
    </Section>
  );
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
  const details = useRef<HTMLDetailsElement>(null);
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!marked || !details.current) return;
    details.current.open = true;
    details.current.querySelector('summary')?.focus({ preventScroll: true });
    line.current?.scrollIntoView({ block: 'center' });
  }, [marked]);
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
              ref={at === marked?.first ? line : undefined}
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

type Asking =
  | { status: 'idle' }
  | { status: 'asking' }
  | { status: 'error'; error: LensError };

function Mentor({
  plan,
  target,
  onShow,
  onUsePlan,
}: {
  plan: Plan;
  target: Target;
  onShow: (citation: Citation) => void;
  onUsePlan: (plan: string) => void;
}) {
  const subject = `${target.owner}/${target.repo}#${String(target.number)}`;
  const [mentor, setMentor] = useState<MentorStatus | LensError | null>(null);
  const [kept, setKept] = useState<KeptAnswer | null>(null);
  const [asking, setAsking] = useState<Asking>({ status: 'idle' });
  const [reply, setReply] = useState<MentorReply | null>(null);
  const running = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    send({ type: 'mentor.status' }).then(setMentor, (error: unknown) => {
      setMentor(LensError.from(error));
    });
    void send({ type: 'mentor.kept' }).then(
      (all) => {
        setKept(all.find((k) => k.subject === subject) ?? null);
      },
      () => {
        setKept(null);
      },
    );
  }, [subject]);
  useEffect(() => {
    refresh();
    return () => {
      running.current?.abort();
    };
  }, [refresh]);

  const ask = async (force: boolean) => {
    const controller = new AbortController();
    running.current = controller;
    setAsking({ status: 'asking' });
    try {
      setReply(
        await send(
          { type: 'mentor.ask', ...target, digest: plan.digest, force },
          controller.signal,
        ),
      );
      setAsking({ status: 'idle' });
    } catch (reason) {
      const error = LensError.from(reason);
      setAsking(
        error.code === 'cancelled'
          ? { status: 'idle' }
          : { status: 'error', error },
      );
    }
    refresh();
  };

  if (asking.status === 'asking') {
    return (
      <Section title="AI explanation">
        <Loading label="The AI is reading the sources" rows={4} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            onClick={() => {
              running.current?.abort();
            }}
          >
            Cancel
          </Button>
          <p className="text-xs text-muted">
            This can take a minute or two. Leaving the page cancels it.
          </p>
        </div>
      </Section>
    );
  }

  const { guide } = plan.brief;
  const rule =
    typeof guide === 'string'
      ? undefined
      : guide.requirements.find((r) => r.id === 'ai');
  const shown = reply ?? kept?.reply ?? null;
  return (
    <Section title="AI explanation">
      {rule && (
        <p className="mb-3 text-[13px] leading-relaxed wrap-anywhere">
          <strong className="font-medium">
            This project has rules about AI tools.
          </strong>{' '}
          <span className="text-muted">“{rule.text}”</span>
        </p>
      )}
      {asking.status === 'error' && (
        <div className="mb-4">
          <ErrorNotice error={asking.error} />
        </div>
      )}
      {shown ? (
        <>
          {!reply && kept && (
            <p className="mb-3 text-xs text-muted">
              You kept this answer <Ago time={kept.keptAt} />. Its line numbers
              belong to the sources of that time.
            </p>
          )}
          <Answer
            reply={shown}
            sources={reply ? plan.sources : (kept?.sources ?? [])}
            // The panel beside it shows today's sources, which can differ from the kept ones.
            onShow={reply ? onShow : null}
            onUsePlan={onUsePlan}
          />
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            {reply && !kept && (
              <Button
                onClick={() => {
                  void send({
                    type: 'mentor.keep',
                    ...target,
                    digest: plan.digest,
                  }).then(refresh, (error: unknown) => {
                    setAsking({
                      status: 'error',
                      error: LensError.from(error),
                    });
                  });
                }}
              >
                Keep for {KEPT_DAYS} days
              </Button>
            )}
            {kept && (
              <Button
                onClick={() => {
                  void send({ type: 'mentor.forget', subject }).then(refresh);
                }}
              >
                Delete the kept copy
              </Button>
            )}
            {mentor && 'provider' in mentor && mentor.left > 0 && (
              <Button look="quiet" onClick={() => void ask(true)}>
                Ask again
              </Button>
            )}
          </div>
        </>
      ) : (
        <Offer
          mentor={mentor}
          sources={plan.sources}
          onAsk={() => void ask(false)}
          onRetry={refresh}
        />
      )}
    </Section>
  );
}

/** Says who would receive what, before anything is sent. */
function Offer({
  mentor,
  sources,
  onAsk,
  onRetry,
}: {
  mentor: MentorStatus | LensError | null;
  sources: Source[];
  onAsk: () => void;
  onRetry: () => void;
}) {
  const text = 'text-[13px] leading-relaxed text-pretty text-muted';
  if (mentor === null)
    return <Loading label="Checking whether AI is available" />;
  if (mentor instanceof LensError) {
    return (
      <>
        <p className={text}>
          The service could not say whether AI is available. Everything else on
          this page works without it.
        </p>
        <Button className="mt-3" onClick={onRetry}>
          Check again
        </Button>
      </>
    );
  }
  if (mentor.available === 'guest') {
    return (
      <>
        <p className={text}>
          Connect GitHub to have an AI explain this issue from the sources on
          this page. Everything else here works without it.
        </p>
        <LinkButton className="mt-3" href="#/settings">
          Connect GitHub
        </LinkButton>
      </>
    );
  }
  if (!mentor.available) {
    return (
      <p className={text}>
        The service you are connected to has no AI provider set up. Everything
        else on this page works without one.
      </p>
    );
  }
  const size = sources.reduce((sum, s) => sum + s.text.length, 0);
  return (
    <>
      <p className={text}>
        An AI can explain this issue in plain words, with the lines it relied
        on.
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
        <dt className="text-muted">Sent to</dt>
        <dd>
          {mentor.provider} <span className="text-muted">({mentor.model})</span>
        </dd>
        <dt className="text-muted">What is sent</dt>
        <dd>
          The {sources.length} public sources on this page, {formatCount(size)}{' '}
          characters
        </dd>
        <dt className="text-muted">What is not</dt>
        <dd>Your name, account, preferences and saved items</dd>
        <dt className="text-muted">Left today</dt>
        <dd className="tabular-nums">
          {mentor.left} of {mentor.limit}
        </dd>
      </dl>
      <Button
        look="primary"
        className="mt-4"
        disabled={mentor.left === 0}
        onClick={onAsk}
      >
        Send to {mentor.provider}
      </Button>
      <p className="mt-2.5 text-xs leading-relaxed text-muted">
        {mentor.provider} can keep what it receives for a time, under its own
        policy. The answer can be wrong.
      </p>
    </>
  );
}

function Answer({
  reply,
  sources,
  onShow,
  onUsePlan,
}: {
  reply: MentorReply;
  sources: Source[];
  onShow: ((citation: Citation) => void) | null;
  onUsePlan: (plan: string) => void;
}) {
  const { answer, removed } = reply;
  const cite = (citations: Citation[]) => (
    <Citations citations={citations} sources={sources} onShow={onShow} />
  );
  const list = (title: string, statements: typeof answer.steps) => (
    <Part title={title} hidden={statements.length === 0}>
      <ul className="space-y-2">
        {statements.map(({ text, citations }, index) => (
          <li key={index}>
            {text} {cite(citations)}
          </li>
        ))}
      </ul>
    </Part>
  );
  return (
    <div className="space-y-4 text-[13px] leading-relaxed wrap-anywhere">
      {list('In plain words', answer.explanation)}
      {list('Useful to know first', answer.prerequisites)}
      {list('What the project asks for', answer.requirements)}
      {list('How to look into it', answer.steps)}
      <Part title="Files to read" hidden={answer.files.length === 0}>
        <ul className="space-y-2">
          {answer.files.map(({ path, reason, citations }, index) => (
            <li key={index}>
              <code className="font-mono text-xs">{path}</code> {reason}{' '}
              {cite(citations)}
            </li>
          ))}
        </ul>
      </Part>
      <Part title="Commands" hidden={answer.commands.length === 0}>
        <ul className="space-y-2">
          {answer.commands.map(({ command, purpose, citations }, index) => (
            <li key={index}>
              <code className="font-mono text-xs whitespace-pre-wrap">
                {command}
              </code>{' '}
              {purpose} {cite(citations)}
            </li>
          ))}
        </ul>
      </Part>
      {list('What to test', answer.tests)}
      {list('Still open', answer.questions)}
      {answer.plan && (
        <Part title="Suggested plan">
          <p className="whitespace-pre-wrap">{answer.plan}</p>
          <Button
            className="mt-2.5"
            onClick={() => {
              onUsePlan(answer.plan);
            }}
          >
            Use as my plan
          </Button>
        </Part>
      )}
      <p className="text-xs text-muted">
        Written by {reply.model} from {reply.provider}. It can be wrong, so
        check the lines.
        {removed > 0 &&
          ` ${removed === 1 ? '1 part was' : `${String(removed)} parts were`} removed because no source supports ${removed === 1 ? 'it' : 'them'}.`}
      </p>
    </div>
  );
}

function Part({
  title,
  hidden = false,
  children,
}: {
  title: string;
  hidden?: boolean;
  children: ReactNode;
}) {
  if (hidden) return null;
  return (
    <div>
      <h3 className="mb-1.5 font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function Citations({
  citations,
  sources,
  onShow,
}: {
  citations: Citation[];
  sources: Source[];
  onShow: ((citation: Citation) => void) | null;
}) {
  if (citations.length === 0)
    return <span className="text-xs text-muted">(not from a source)</span>;
  return citations.map((citation, index) => {
    const source = sources[citation.source - 1];
    if (!source) return null;
    const { first, last } = citation;
    const name = `${source.title}, ${last > first ? `lines ${String(first)}–${String(last)}` : `line ${String(first)}`}`;
    return (
      <span key={index} className="mr-1.5 text-xs">
        {onShow ? (
          <TextButton
            onClick={() => {
              onShow(citation);
            }}
          >
            {name}
          </TextButton>
        ) : (
          <TextLink
            href={source.lines ? atLine(source.url, first) : source.url}
          >
            {name}
          </TextLink>
        )}
      </span>
    );
  });
}
