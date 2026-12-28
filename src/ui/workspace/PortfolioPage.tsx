import { useEffect, useMemo, useState } from 'react';
import * as v from 'valibot';
import {
  DEFAULT_PERIOD,
  localDate,
  Login,
  Period,
  type ActivityReport,
} from '@/lib/github/activity';
import { digestOf } from '@/lib/github/plan';
import {
  evidenceOf,
  nextSteps,
  portfolioSources,
  SECTIONS,
  toMarkdown,
  type SectionKey,
} from '@/lib/portfolio';
import { ChipOption, OptionGroup } from '../fields';
import { explainError, formatCount } from '../format';
import { navigate, useRequest } from '../hooks';
import { useLibrary } from '../library';
import {
  Ago,
  Button,
  Day,
  EmptyState,
  ErrorNotice,
  Fact,
  Facts,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Proportions,
  Section,
  TextButton,
  TextLink,
} from '../parts';
import { ActivityPage, download, PeriodSelect } from './ActivityPage';
import { activityPath, portfolioPath } from './address';
import { Draft, Mentor, useMarked, useReveal } from './mentor';

/** Describes someone's public contributions in words that they can check and edit. */
export function PortfolioPage({
  scope,
  query,
  account,
}: {
  scope: string;
  query: string;
  account: string | null;
}) {
  const params = new URLSearchParams(query);
  const login = v.safeParse(Login, params.get('login'));
  const chosen = v.safeParse(Period, params.get('period'));
  if (!login.success)
    return <ActivityPage scope={scope} query="" account={account} />;
  return (
    <Loaded
      key={login.output}
      scope={scope}
      login={login.output}
      period={chosen.success ? chosen.output : DEFAULT_PERIOD}
      account={account}
    />
  );
}

function Loaded({
  scope,
  login,
  period,
  account,
}: {
  scope: string;
  login: string;
  period: string;
  account: string | null;
}) {
  const { state, refresh } = useRequest<{
    type: 'activity.load';
    login: string;
    period: string;
    force: boolean;
  }>({ type: 'activity.load', login, period }, scope);
  const report = state.status === 'ready' ? state.value : null;
  return (
    <div className="space-y-4">
      <Panel className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight wrap-anywhere">
            {report?.name ?? login}
          </h2>
          <p className="text-xs text-muted">
            <TextLink href={`https://github.com/${login}`}>{login}</TextLink>
            {report && (
              <>
                {' '}
                Loaded <Ago time={report.fetchedAt} />.{' '}
                <TextButton
                  onClick={refresh}
                  disabled={state.status === 'ready' && state.refreshing}
                >
                  Refresh
                </TextButton>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodSelect
            period={period}
            joined={report?.joined ?? null}
            onChange={(next) => {
              navigate(portfolioPath(login, next), { replace: true });
            }}
          />
          <LinkButton look="quiet" href={`#${activityPath(login, period)}`}>
            See every contribution
          </LinkButton>
        </div>
      </Panel>
      {state.status === 'error' ? (
        <Panel className="space-y-3 p-5">
          <ErrorNotice error={state.error} />
          {state.error.code !== 'not_found' && (
            <Button onClick={refresh}>Try again</Button>
          )}
        </Panel>
      ) : !report ? (
        <Panel>
          <Loading label="Reading public contributions" rows={6} />
        </Panel>
      ) : (
        <Workbench
          key={`${report.period} ${String(report.fetchedAt)}`}
          report={report}
          mine={account?.toLowerCase() === report.login.toLowerCase()}
        />
      )}
    </div>
  );
}

function Workbench({
  report,
  mine,
}: {
  report: ActivityReport;
  mine: boolean;
}) {
  const [sections, setSections] = useState(
    Object.keys(SECTIONS) as SectionKey[],
  );
  const [intro, setIntro] = useState('');
  /** Null until someone changes the text by hand. From then on nothing overwrites it. */
  const [edited, setEdited] = useState<string | null>(null);
  const [marked, show] = useMarked();
  const { sources, omitted } = useMemo(
    () => portfolioSources(report),
    [report],
  );
  const [digest, setDigest] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void digestOf(sources).then((value) => {
      if (current) setDigest(value);
    });
    return () => {
      current = false;
    };
  }, [sources]);
  const text = edited ?? toMarkdown(report, sections, intro);
  const empty = sources.length === 0;
  return (
    <div className="space-y-4">
      {report.stale && (
        <Notice title="Showing a saved copy">
          {explainError(report.stale).title}.{' '}
          {explainError(report.stale).advice}
        </Notice>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[2fr_3fr]">
        <div className="@container min-w-0 space-y-4">
          {!empty && <EvidencePart report={report} />}
          <Steps report={report} />
          {mine && !empty && digest && (
            <Mentor
              subject={{
                about: 'portfolio',
                login: report.login,
                period: report.period,
              }}
              sources={sources}
              omitted={omitted}
              digest={digest}
              labelOf={({ first }, { title }) =>
                `${title}, line ${String(first)}`
              }
              onShow={show}
              onUseDraft={(draft) => {
                if (edited === null) setIntro(draft);
                else setEdited(`${draft}\n\n${edited}`);
              }}
            />
          )}
        </div>
        <div className="min-w-0 space-y-4">
          {empty ? (
            <Panel>
              <EmptyState title="Nothing to describe in this period">
                GitHub lists no public pull request, issue or review. Try a
                longer period, or start with one of the next steps.
              </EmptyState>
            </Panel>
          ) : (
            <>
              <Panel className="p-4">
                {edited !== null ? (
                  <p className="text-[13px] text-muted">
                    You changed the text, so the choice of sections no longer
                    applies.{' '}
                    <TextButton
                      onClick={() => {
                        setEdited(null);
                      }}
                    >
                      Undo my changes
                    </TextButton>
                  </p>
                ) : (
                  <OptionGroup legend="Include">
                    {(Object.keys(SECTIONS) as SectionKey[]).map((key) => (
                      <ChipOption
                        key={key}
                        type="checkbox"
                        checked={sections.includes(key)}
                        onChange={() => {
                          setSections((now) =>
                            now.includes(key)
                              ? now.filter((k) => k !== key)
                              : [...now, key],
                          );
                        }}
                      >
                        {SECTIONS[key]}
                      </ChipOption>
                    ))}
                  </OptionGroup>
                )}
              </Panel>
              <Draft
                title="Portfolio text"
                value={text}
                rows={24}
                onChange={setEdited}
                note="Markdown, with a link to every source. It stays in this browser until you save or copy it. Read it before you share it."
              >
                <Button
                  className="mt-3"
                  look="primary"
                  onClick={() => {
                    download(
                      `${report.login}-portfolio-${report.period}.md`,
                      'text/markdown',
                      text,
                    );
                  }}
                >
                  Save as a file
                </Button>
              </Draft>
              {mine && <Lines sources={sources} marked={marked} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function EvidencePart({ report }: { report: ActivityReport }) {
  const evidence = evidenceOf(report);
  const top = (list: [string, number][]) =>
    list
      .slice(0, 6)
      .map(([name, count]) => `${name} (${String(count)})`)
      .join(', ');
  return (
    <Section title="What the evidence covers">
      {evidence.languages.length > 0 && (
        <>
          <h3 className="mb-2 text-[13px] font-medium">
            Main languages of the projects
          </h3>
          <Proportions parts={evidence.languages} />
          <p className="mt-2 text-xs text-muted">
            Share of {formatCount(report.repositories.length)} projects
            {evidence.unknownLanguage > 0 &&
              `, ${formatCount(evidence.unknownLanguage)} of them without a known language`}
            . It is not a measure of skill.
          </p>
        </>
      )}
      <div className="mt-3">
        <Facts>
          <Fact label="Merged in other owners’ projects">
            {formatCount(evidence.merged.length)}
          </Fact>
          <Fact label="Other owners’ projects">
            {formatCount(evidence.others)}
          </Fact>
          {evidence.first && evidence.last && (
            <Fact label="Opened between">
              <Day time={`${evidence.first}T00:00:00`} /> and{' '}
              <Day time={`${evidence.last}T00:00:00`} />
            </Fact>
          )}
        </Facts>
      </div>
      {evidence.categories.length > 0 && (
        <p className="mt-3 text-[13px] leading-relaxed">
          <span className="text-muted">Kinds of project:</span>{' '}
          {top(evidence.categories)}
        </p>
      )}
      {evidence.topics.length > 0 && (
        <p className="mt-1.5 text-[13px] leading-relaxed wrap-anywhere">
          <span className="text-muted">Topics:</span> {top(evidence.topics)}
        </p>
      )}
      <h3 className="mt-4 text-[13px] font-medium">What is missing</h3>
      <ul className="mt-1 space-y-1 text-xs leading-relaxed text-muted">
        {evidence.gaps.map((gap) => (
          <li key={gap}>{gap}</li>
        ))}
      </ul>
    </Section>
  );
}

function Steps({ report }: { report: ActivityReport }) {
  const { library, saveMilestone } = useLibrary();
  if (!library) return null;
  const steps = nextSteps(report, library.profile);
  const has = (kind: string) =>
    library.milestones.some(
      (m) =>
        m.kind === kind && m.login.toLowerCase() === report.login.toLowerCase(),
    );
  return (
    <Section title="Possible next steps">
      {steps.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-muted">
          Nothing stands out in this period. Choose languages and goals in your
          preferences to get ideas that fit them.
        </p>
      ) : (
        <ul className="space-y-4">
          {steps.map(({ title, why, link, goal }) => (
            <li key={title} className="text-[13px] leading-relaxed">
              <p className="font-medium wrap-anywhere">{title}</p>
              <p className="text-muted">{why}</p>
              <p className="mt-0.5 flex flex-wrap gap-x-4">
                {link.href.startsWith('#') ? (
                  <a
                    href={link.href}
                    className="rounded-sm underline decoration-ink/30 underline-offset-[3px] hover:decoration-ink"
                  >
                    {link.label}
                  </a>
                ) : (
                  <TextLink href={link.href}>{link.label}</TextLink>
                )}
                {goal &&
                  (has(goal.kind) ? (
                    <span className="text-muted">Set as a goal</span>
                  ) : (
                    <TextButton
                      onClick={() => {
                        void saveMilestone({
                          ...goal,
                          id: crypto.randomUUID(),
                          login: report.login,
                          since: localDate(new Date()),
                        });
                      }}
                    >
                      Make it a goal
                    </TextButton>
                  ))}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">
        {library.profile ? (
          'Based on this period and your preferences, by fixed rules.'
        ) : (
          <>
            Based on this period only.{' '}
            <a
              href="#/preferences"
              className="rounded-sm underline underline-offset-[3px] hover:text-ink"
            >
              Add your preferences
            </a>{' '}
            for ideas that fit you.
          </>
        )}
      </p>
    </Section>
  );
}

/** Exactly the text that an AI would get, and the lines its answer points to. */
function Lines({
  sources,
  marked,
}: {
  sources: ReturnType<typeof portfolioSources>['sources'];
  marked: ReturnType<typeof useMarked>[0];
}) {
  return (
    <Section title="Sources, line by line">
      <div className="space-y-2">
        {sources.map((source, index) => (
          <SourceLines
            key={source.title}
            title={source.title}
            lines={source.text.split('\n')}
            marked={marked?.source === index + 1 ? marked : null}
          />
        ))}
      </div>
    </Section>
  );
}

function SourceLines({
  title,
  lines,
  marked,
}: {
  title: string;
  lines: string[];
  marked: ReturnType<typeof useMarked>[0];
}) {
  const details = useReveal(marked);
  return (
    <details ref={details} className="text-[13px]">
      <summary className="cursor-pointer text-muted">
        {title},{' '}
        {lines.length === 1 ? '1 line' : `${String(lines.length)} lines`}
      </summary>
      <ol
        tabIndex={0}
        aria-label={title}
        className="mt-2 max-h-96 list-decimal space-y-1 overflow-y-auto pl-10 text-xs leading-relaxed wrap-anywhere"
      >
        {lines.map((line, index) => (
          <li key={index}>
            {marked && index + 1 >= marked.first && index < marked.last ? (
              <mark className="bg-ink/10 text-ink">{line}</mark>
            ) : (
              line
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
