import { Copy } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { LensError } from '@/lib/errors';
import type { Source } from '@/lib/github/plan';
import {
  KEPT_DAYS,
  type Citation,
  type KeptAnswer,
  type MentorReply,
  type MentorStatus,
} from '@/lib/mentor';
import { nameSubject, send, type Subject } from '@/lib/messages';
import { formatCount } from '../format';
import {
  Ago,
  Button,
  ErrorNotice,
  FIELD,
  LinkButton,
  Loading,
  Section,
  TextButton,
  TextLink,
} from '../parts';

export interface Target {
  owner: string;
  repo: string;
  number: number;
}
/** Which lines are marked, and a counter so that choosing the same ones again scrolls again. */
export interface Marked extends Citation {
  time: number;
}

export function useMarked() {
  const [marked, setMarked] = useState<Marked | null>(null);
  const show = useCallback((citation: Citation) => {
    setMarked({ ...citation, time: Date.now() });
  }, []);
  return [marked, show] as const;
}

/** Opens the marked source and brings its first marked line into view. */
export function useReveal(marked: Marked | null) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!marked || !details.current) return;
    details.current.open = true;
    details.current.querySelector('summary')?.focus({ preventScroll: true });
    // The lines may appear only now that it is open.
    requestAnimationFrame(() => {
      details.current?.querySelector('mark')?.scrollIntoView({
        block: 'center',
      });
    });
  }, [marked]);
  return details;
}

export const atLine = (url: string, line: number) =>
  `${url}?plain=1#L${String(line)}`;

/** Text to edit and copy. Nothing is ever posted. */
export function Draft({
  title,
  value,
  onChange,
  note = 'Change it to fit. It is never posted for you, and it is gone when you leave this page.',
  rows = 12,
  children,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
  note?: string;
  rows?: number;
  /** More to do with the text, after the copy button. */
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Section
      title={title}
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
        aria-label={title}
        value={value}
        rows={rows}
        spellCheck={false}
        onChange={(event) => {
          setCopied(false);
          onChange(event.target.value);
        }}
        className={`${FIELD} block h-auto w-full resize-y px-3.5 py-2.5 text-[13px] leading-relaxed`}
      />
      {children}
      <p className="mt-2 text-xs text-muted">{note}</p>
    </Section>
  );
}

type Asking =
  | { status: 'idle' }
  | { status: 'asking' }
  | { status: 'error'; error: LensError };

const WORDS = {
  issue: {
    offer: 'explain this issue in plain words',
    explanation: 'In plain words',
    draft: 'Suggested plan',
    use: 'Use as my plan',
  },
  pull: {
    offer: 'summarize this change and point out what to check',
    explanation: 'What it changes',
    draft: 'Draft notes',
    use: 'Use as my notes',
  },
  portfolio: {
    offer: 'draft a summary and résumé lines about your contributions',
    explanation: 'What the evidence shows',
    draft: 'Draft summary',
    use: 'Use as introduction',
  },
};

export function Mentor({
  subject,
  sources,
  omitted,
  digest,
  rule,
  labelOf,
  onShow,
  onUseDraft,
}: {
  subject: Subject;
  sources: Source[];
  /** What is not sent, when the page does not list it elsewhere. */
  omitted?: string[];
  digest: string;
  /** What the project says about AI tools, in its own words. */
  rule?: string | undefined;
  /** Names the cited lines the way the page shows them. */
  labelOf: (citation: Citation, source: Source) => string;
  onShow: (citation: Citation) => void;
  onUseDraft: (text: string) => void;
}) {
  const { about } = subject;
  const name = nameSubject(subject);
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
        setKept(all.find((k) => k.subject === name) ?? null);
      },
      () => {
        setKept(null);
      },
    );
  }, [name]);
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
          { type: 'mentor.ask', subject, digest, force },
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

  const shown = reply ?? kept?.reply ?? null;
  return (
    <Section title="AI explanation">
      {rule && (
        <p className="mb-3 text-[13px] leading-relaxed wrap-anywhere">
          <strong className="font-medium">
            This project has rules about AI tools.
          </strong>{' '}
          <span className="text-muted">“{rule}”</span>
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
            about={about}
            labelOf={labelOf}
            sources={reply ? sources : (kept?.sources ?? [])}
            // The panel beside it shows today's sources, which can differ from the kept ones.
            onShow={reply ? onShow : null}
            onUseDraft={onUseDraft}
          />
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            {reply && !kept && (
              <Button
                onClick={() => {
                  void send({
                    type: 'mentor.keep',
                    subject,
                    digest,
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
                  void send({ type: 'mentor.forget', subject: name }).then(
                    refresh,
                  );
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
          about={about}
          mentor={mentor}
          sources={sources}
          omitted={omitted}
          onAsk={() => void ask(false)}
          onRetry={refresh}
        />
      )}
    </Section>
  );
}

/** Says who would receive what, before anything is sent. */
function Offer({
  about,
  mentor,
  sources,
  omitted,
  onAsk,
  onRetry,
}: {
  about: Subject['about'];
  mentor: MentorStatus | LensError | null;
  sources: Source[];
  omitted: string[] | undefined;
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
          Connect GitHub to have an AI {WORDS[about].offer} from the text on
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
        An AI can {WORDS[about].offer}, with the lines it relied on.
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
        <dt className="text-muted">Sent to</dt>
        <dd>
          {mentor.provider} <span className="text-muted">({mentor.model})</span>
        </dd>
        <dt className="text-muted">What is sent</dt>
        <dd>
          {about === 'portfolio'
            ? 'Your username and the public contributions listed here'
            : `The ${String(sources.length)} public sources on this page`}
          , {formatCount(size)} characters
        </dd>
        <dt className="text-muted">What is not</dt>
        <dd>
          {about === 'portfolio'
            ? 'Private work, preferences, goals and saved items'
            : 'Your name, account, preferences and saved items'}
        </dd>
        <dt className="text-muted">Left today</dt>
        <dd className="tabular-nums">
          {mentor.left} of {mentor.limit}
        </dd>
      </dl>
      {omitted && (
        <details className="mt-2.5 text-[13px]">
          <summary className="cursor-pointer text-muted">
            List what is sent
          </summary>
          <ul className="mt-1.5 space-y-0.5 text-xs leading-relaxed wrap-anywhere">
            {sources.map(({ title }) => (
              <li key={title}>{title}</li>
            ))}
            {omitted.map((text) => (
              <li key={text} className="text-muted">
                {text}
              </li>
            ))}
          </ul>
        </details>
      )}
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
  about,
  reply,
  sources,
  labelOf,
  onShow,
  onUseDraft,
}: {
  about: Subject['about'];
  labelOf: (citation: Citation, source: Source) => string;
  reply: MentorReply;
  sources: Source[];
  onShow: ((citation: Citation) => void) | null;
  onUseDraft: (text: string) => void;
}) {
  const { answer, removed } = reply;
  const cite = (citations: Citation[]) => (
    <Citations
      citations={citations}
      sources={sources}
      labelOf={labelOf}
      onShow={onShow}
    />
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
      {list(WORDS[about].explanation, answer.explanation)}
      {list('Worth checking, not confirmed', answer.concerns)}
      {list('Résumé lines, each from a source', answer.bullets)}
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
      {list(
        about === 'portfolio'
          ? 'To think about for an interview'
          : 'Still open',
        answer.questions,
      )}
      {answer.plan && (
        <Part title={WORDS[about].draft}>
          <p className="whitespace-pre-wrap">{answer.plan}</p>
          <Button
            className="mt-2.5"
            onClick={() => {
              onUseDraft(answer.plan);
            }}
          >
            {WORDS[about].use}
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
  labelOf,
  onShow,
}: {
  labelOf: (citation: Citation, source: Source) => string;
  citations: Citation[];
  sources: Source[];
  onShow: ((citation: Citation) => void) | null;
}) {
  if (citations.length === 0)
    return <span className="text-xs text-muted">(not from a source)</span>;
  return citations.map((citation, index) => {
    const source = sources[citation.source - 1];
    if (!source) return null;
    const { first } = citation;
    const name = labelOf(citation, source);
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
