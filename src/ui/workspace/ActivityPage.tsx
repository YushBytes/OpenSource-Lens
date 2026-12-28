import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import * as v from 'valibot';
import {
  buckets,
  coveredSince,
  DEFAULT_PERIOD,
  GOAL_KINDS,
  itemsOf,
  KINDS,
  Login,
  Period,
  PERIODS,
  progress,
  toCsv,
  toJson,
  type Activity,
  type ActivityReport,
  type ActivityRepository,
  type GoalKind,
  type Kind,
} from '@/lib/github/activity';
import { explainError, formatCount, formatDay, formatMonth } from '../format';
import { navigate, useNow, useRequest } from '../hooks';
import { useLibrary } from '../library';
import { ChipOption, Label, OptionGroup } from '../fields';
import {
  Ago,
  Bars,
  Button,
  Day,
  EmptyState,
  ErrorNotice,
  FIELD,
  IconButton,
  Loading,
  Notice,
  Panel,
  Section,
  Select,
  TextButton,
  TextLink,
  Unavailable,
} from '../parts';
import { activityPath, researchPath } from './address';

export function ActivityPage({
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
  if (!login.success) return <Choose account={account} />;
  return (
    <Loaded
      key={login.output}
      scope={scope}
      login={login.output}
      period={chosen.success ? chosen.output : DEFAULT_PERIOD}
    />
  );
}

/** Nothing is loaded until someone asks for a person, themselves included. */
function Choose({ account }: { account: string | null }) {
  return (
    <Panel className="max-w-2xl p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">
        Whose contributions?
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-pretty text-muted">
        See the public pull requests, issues and reviews of a GitHub account,
        with a link to each one. Private work is never read.
      </p>
      <div className="mt-4">
        <LoginForm />
      </div>
      {account && (
        <Button
          className="mt-4"
          onClick={() => {
            navigate(activityPath(account));
          }}
        >
          Show mine, {account}
        </Button>
      )}
    </Panel>
  );
}

function LoginForm({
  initial = '',
  period,
}: {
  initial?: string;
  period?: string;
}) {
  const [text, setText] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const login = v.safeParse(Login, text.trim().replace(/^@/, ''));
        setInvalid(!login.success);
        if (login.success) navigate(activityPath(login.output, period));
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="GitHub username"
          placeholder="GitHub username"
          autoComplete="off"
          spellCheck={false}
          value={text}
          aria-invalid={invalid}
          onChange={(event) => {
            setText(event.target.value);
            setInvalid(false);
          }}
          className={`${FIELD} min-h-10 max-w-72 px-3`}
        />
        <Button
          type="submit"
          size="md"
          look={initial ? 'secondary' : 'primary'}
        >
          Show
        </Button>
      </div>
      {invalid && (
        <p role="alert" className="mt-1.5 text-xs">
          A username has letters, numbers and hyphens, like octocat.
        </p>
      )}
    </form>
  );
}

function Loaded({
  scope,
  login,
  period,
}: {
  scope: string;
  login: string;
  period: string;
}) {
  const { state, refresh } = useRequest<{
    type: 'activity.load';
    login: string;
    period: string;
    force: boolean;
  }>({ type: 'activity.load', login, period }, scope);
  const report =
    state.status === 'ready'
      ? state.value
      : state.status === 'loading'
        ? state.previous
        : null;
  const waiting = state.status === 'loading';
  return (
    <div className="space-y-4">
      <Panel className="flex flex-wrap items-start justify-between gap-3 p-4">
        <LoginForm initial={login} period={period} />
        <PeriodSelect
          period={period}
          joined={report?.joined ?? null}
          onChange={(next) => {
            navigate(activityPath(login, next), { replace: true });
          }}
        />
      </Panel>
      {state.status === 'error' ? (
        <Panel className="space-y-3 p-5">
          {state.error.code === 'not_found' ? (
            <Notice title={`GitHub has no account named ${login}`}>
              Check the spelling. The account may have been renamed or deleted.
            </Notice>
          ) : (
            <>
              <ErrorNotice error={state.error} />
              <Button onClick={refresh}>Try again</Button>
            </>
          )}
        </Panel>
      ) : !report ? (
        <Panel>
          <Loading label="Reading public contributions" rows={6} />
        </Panel>
      ) : (
        <section
          aria-label="Contributions"
          aria-busy={waiting}
          className={`transition-opacity duration-150 ${waiting ? 'opacity-50' : ''}`}
        >
          <Report
            // Filters do not carry over to another period.
            key={`${report.login} ${report.period}`}
            report={report}
            refreshing={state.status === 'ready' && state.refreshing}
            onRefresh={refresh}
          />
        </section>
      )}
    </div>
  );
}

function PeriodSelect({
  period,
  joined,
  onChange,
}: {
  period: string;
  joined: string | null;
  onChange: (period: string) => void;
}) {
  const now = new Date().getFullYear();
  const first = joined ? new Date(joined).getFullYear() : now;
  const years = Array.from({ length: Math.max(1, now - first + 1) }, (_, i) =>
    String(now - i),
  );
  if (/^\d/.test(period) && !(period in PERIODS) && !years.includes(period))
    years.push(period);
  return (
    <label className="flex min-h-10 items-center gap-2 text-[13px] text-muted">
      Period
      <Select
        value={period}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {Object.entries(PERIODS).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
        {years.map((year) => (
          <option key={year}>{year}</option>
        ))}
      </Select>
    </label>
  );
}

const PAGE = 40;

function Report({
  report,
  refreshing,
  onRefresh,
}: {
  report: ActivityReport;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [repository, setRepository] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const all = itemsOf(report.work);
  const items = all.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      (!repository || item.repository === repository),
  );
  const name = repository ?? 'all repositories';
  return (
    <div className="space-y-4">
      {report.stale && (
        <Notice title="Showing a saved copy">
          {explainError(report.stale).title}.{' '}
          {explainError(report.stale).advice}
        </Notice>
      )}
      <Panel>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
          <h2 className="text-lg font-semibold tracking-tight wrap-anywhere">
            {report.name ?? report.login}
            <span className="ml-2 text-[13px] font-normal text-muted">
              <TextLink href={`https://github.com/${report.login}`}>
                {report.login}
              </TextLink>
            </span>
          </h2>
          <p className="text-xs text-muted">
            Opened <Day time={report.from} /> to{' '}
            {report.to ? <Day time={report.to} /> : 'today'}, in your time zone.
            Loaded <Ago time={report.fetchedAt} />.{' '}
            <TextButton onClick={onRefresh} disabled={refreshing}>
              {refreshing ? 'Refreshing' : 'Refresh'}
            </TextButton>
          </p>
        </div>
        <Figures report={report} />
        <Limits report={report} />
      </Panel>
      {all.length === 0 ? (
        <Panel>
          <EmptyState title="No public contributions in this period">
            GitHub lists no public pull request, issue or review. Try a longer
            period. Commits pushed without a pull request do not appear here.
          </EmptyState>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <Panel className="order-last lg:order-none">
            <div className="space-y-4 p-4">
              <h2 className="text-base font-semibold">Timeline</h2>
              <OptionGroup legend="Type of work">
                {([null, ...Object.keys(KINDS)] as (Kind | null)[]).map(
                  (key) => (
                    <ChipOption
                      key={key}
                      type="radio"
                      name="kind"
                      checked={kind === key}
                      onChange={() => {
                        setKind(key);
                        setShown(PAGE);
                      }}
                    >
                      {key ? KINDS[key] : 'All'}
                    </ChipOption>
                  ),
                )}
              </OptionGroup>
              <Chart report={report} items={items} kind={kind} />
              <p role="status" className="text-[13px] text-muted">
                {formatCount(items.length)} in {name}.{' '}
                {repository && (
                  <TextButton
                    onClick={() => {
                      setRepository(null);
                    }}
                  >
                    Show all repositories
                  </TextButton>
                )}
              </p>
            </div>
            <Timeline items={items.slice(0, shown)} />
            {items.length > shown && (
              <div className="border-t border-line p-4">
                <Button
                  onClick={() => {
                    setShown(shown + PAGE);
                  }}
                >
                  Show more
                </Button>
              </div>
            )}
          </Panel>
          <div className="@container space-y-4">
            <Goals report={report} />
            <Repositories
              report={report}
              selected={repository}
              onSelect={(next) => {
                setRepository(next);
                setShown(PAGE);
              }}
            />
            <Export report={report} />
          </div>
        </div>
      )}
      {all.length === 0 && (
        <div className="@container max-w-md">
          <Goals report={report} />
        </div>
      )}
    </div>
  );
}

function Figures({ report }: { report: ActivityReport }) {
  const { pull, issue, review } = report.work;
  const count = (state: Activity['state'][]) =>
    pull === 'unavailable'
      ? null
      : pull.items.filter((i) => state.includes(i.state)).length;
  const others = report.repositories.filter((r) => r.relation === 'other');
  const total = (work: typeof pull) =>
    work === 'unavailable' ? null : work.total;
  const part = pull !== 'unavailable' && !pull.complete;
  const partOf = part ? `of the newest ${formatCount(pull.items.length)}` : '';
  const allLoaded = Object.values(report.work).every(
    (work) => work !== 'unavailable' && work.complete,
  );
  const figures: [string, number | null, string][] = [
    ['Pull requests opened', total(pull), ''],
    ['Merged', count(['merged']), partOf],
    ['Still open', count(['open', 'draft']), partOf],
    ['Closed unmerged', count(['closed']), partOf],
    ['Issues opened', total(issue), ''],
    ['Pull requests reviewed', total(review), 'by other people'],
    [
      'Other people’s projects',
      others.length,
      allLoaded ? '' : 'in what was loaded',
    ],
  ];
  return (
    <dl className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-4 lg:grid-cols-7">
      {figures.map(([label, value, note]) => (
        <div
          key={label}
          className="flex flex-col bg-surface px-4 py-3.5 last:max-lg:col-span-2 sm:last:max-lg:col-span-1"
        >
          <dt className="text-xs leading-snug text-muted">{label}</dt>
          <dd className="mt-auto pt-1.5 text-xl font-semibold tracking-tight tabular-nums">
            {value === null ? (
              <span className="text-sm">
                <Unavailable />
              </span>
            ) : (
              formatCount(value)
            )}
            {note && (
              <span className="block text-xs font-normal tracking-normal text-muted">
                {note}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What these numbers leave out. Always visible, because every one of them has limits. */
function Limits({ report }: { report: ActivityReport }) {
  const parts = (Object.keys(KINDS) as Kind[]).flatMap((kind) => {
    const work = report.work[kind];
    const since = coveredSince(report, kind);
    return work === 'unavailable'
      ? [`${KINDS[kind]} could not be loaded.`]
      : work.complete
        ? []
        : [
            `${KINDS[kind]}: the newest ${formatCount(work.items.length)} of ${formatCount(work.total)} are loaded${since ? `, back to ${formatDay(since)}` : ''}. Choose a shorter period to see all.`,
          ];
  });
  return (
    <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-pretty text-muted">
      {parts.map((text) => `${text} `)}
      Public work only, counted by the date an issue or pull request was opened.
      GitHub’s search leaves out private work, commits without a pull request
      and deleted repositories, so this is not a lifetime total.
    </p>
  );
}

function Chart({
  report,
  items,
  kind,
}: {
  report: ActivityReport;
  items: Activity[];
  kind: Kind | null;
}) {
  const now = useNow();
  const { unit, buckets: list } = buckets(report, items, now);
  const nameOf = (start: Date) =>
    unit === 'month'
      ? formatMonth(start)
      : unit === 'week'
        ? `Week of ${formatDay(start)}`
        : formatDay(start);
  const most = Math.max(...list.map((b) => b.count), 0);
  const first = list[0]?.start;
  const last = list.at(-1)?.start;
  // Before the latest of these moments, some work exists that is not in the bars.
  const partial = (kind ? [kind] : (Object.keys(KINDS) as Kind[]))
    .filter((k) => {
      const work = report.work[k];
      return work !== 'unavailable' && !work.complete;
    })
    .map((k) => coveredSince(report, k) ?? '')
    .sort()
    .at(-1);
  return (
    <div className="pt-6">
      <Bars
        label={`${formatCount(items.length)} contributions by ${unit}. The busiest ${unit} had ${formatCount(most)}.`}
        bars={list.map(({ start, count }) => ({ name: nameOf(start), count }))}
        axis={[first, last].flatMap((date) => (date ? [nameOf(date)] : []))}
      />
      {partial && (
        <p className="mt-2 text-xs text-muted">
          Before {formatDay(partial)}, the bars are lower than the real number:
          only the newest work is loaded.
        </p>
      )}
    </div>
  );
}

const STATES: Record<Activity['state'], string> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  closed: 'Closed',
};
const DOTS: Record<Activity['state'], string> = {
  open: 'bg-mint',
  draft: 'border-[1.5px] border-muted',
  merged: 'bg-lilac',
  closed: 'bg-rose',
};
const NOUNS: Record<Kind, string> = {
  pull: 'Pull request',
  issue: 'Issue',
  review: 'Review',
};

function Timeline({ items }: { items: Activity[] }) {
  const months = new Map<string, Activity[]>();
  for (const item of items) {
    const month = formatMonth(item.at);
    months.set(month, [...(months.get(month) ?? []), item]);
  }
  return [...months].map(([month, list]) => (
    <section key={month} aria-label={month} className="border-t border-line">
      <h3 className="px-4 pt-3.5 pb-1 text-[13px] font-semibold">{month}</h3>
      <ul>
        {list.map((item) => (
          <li
            key={`${item.kind} ${String(item.id)}`}
            className="px-4 py-2 last:pb-4"
          >
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm text-sm leading-snug font-medium wrap-anywhere decoration-ink/30 underline-offset-[3px] hover:underline"
            >
              {item.title}
            </a>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${DOTS[item.state]}`}
                />
                {NOUNS[item.kind]}, {STATES[item.state].toLowerCase()}
              </span>
              <span className="wrap-anywhere">{item.repository}</span>
              <Day time={item.at} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  ));
}

const GROUPS: [ActivityRepository['relation'], string][] = [
  ['other', 'Other people’s projects'],
  ['own', 'Their own'],
  ['fork', 'Their forks'],
  [null, 'Their own or a fork, details not loaded'],
];

function Repositories({
  report,
  selected,
  onSelect,
}: {
  report: ActivityReport;
  selected: string | null;
  onSelect: (name: string | null) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <Section title="Repositories">
      {GROUPS.map(([relation, title]) => {
        const list = report.repositories.filter((r) => r.relation === relation);
        if (list.length === 0) return null;
        return (
          <div key={title} className="mb-4 last:mb-0">
            <h3 className="flex justify-between gap-3 pb-1.5 text-xs text-muted">
              {title}
              <span className="tabular-nums">{formatCount(list.length)}</span>
            </h3>
            <ul>
              {list.slice(0, all ? undefined : 8).map((repository) => {
                const { counts, name } = repository;
                return (
                  <li
                    key={name}
                    className="flex items-center gap-2 border-t border-line"
                  >
                    <button
                      type="button"
                      aria-pressed={selected === name}
                      onClick={() => {
                        onSelect(selected === name ? null : name);
                      }}
                      className={`min-w-0 flex-1 cursor-pointer rounded-md py-2 text-left text-[13px] wrap-anywhere hover:underline ${selected === name ? 'font-semibold' : ''}`}
                    >
                      {name}
                      <span className="block text-xs font-normal text-muted">
                        {[
                          repository.language,
                          counts.pull && `${formatCount(counts.pull)} opened`,
                          counts.issue &&
                            `${formatCount(counts.issue)} ${counts.issue === 1 ? 'issue' : 'issues'}`,
                          counts.review &&
                            `${formatCount(counts.review)} reviewed`,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </button>
                    <TextLinkHere name={name} />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {!all &&
        GROUPS.some(
          ([relation]) =>
            report.repositories.filter((r) => r.relation === relation).length >
            8,
        ) && (
          <Button
            onClick={() => {
              setAll(true);
            }}
          >
            Show every repository
          </Button>
        )}
    </Section>
  );
}

const TextLinkHere = ({ name }: { name: string }) => (
  <a
    href={`#${researchPath(name)}`}
    aria-label={`Research ${name}`}
    className="shrink-0 rounded-sm text-xs text-muted underline decoration-ink/30 underline-offset-[3px] hover:text-ink"
  >
    Research
  </a>
);

/** Local date as `YYYY-MM-DD`, which is also what a date field uses. */
const localDate = (date: Date) =>
  [
    String(date.getFullYear()),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

/** Personal goals. They stay in this browser and are never compared with anyone. */
function Goals({ report }: { report: ActivityReport }) {
  const { library, saveMilestone, removeMilestone } = useLibrary();
  const [adding, setAdding] = useState(false);
  const goals =
    library?.milestones.filter(
      (m) => m.login.toLowerCase() === report.login.toLowerCase(),
    ) ?? [];
  return (
    <Section
      title="Goals"
      aside={
        !adding &&
        goals.length > 0 && (
          <span className="text-xs">
            <TextButton
              onClick={() => {
                setAdding(true);
              }}
            >
              Add a goal
            </TextButton>
          </span>
        )
      }
    >
      {goals.length > 0 && (
        <ul>
          {goals.map((goal) => {
            const count = progress(goal, report);
            return (
              <li
                key={goal.id}
                className="flex items-start gap-2 border-t border-line py-2.5 text-[13px]"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {GOAL_KINDS[goal.kind]}: {goal.target}
                  </p>
                  <p className="text-xs text-muted tabular-nums">
                    {count === null ? (
                      'Progress unavailable: this period does not cover it'
                    ) : (
                      <>
                        {formatCount(count)} of {goal.target}
                        {count >= goal.target && ', reached'}
                      </>
                    )}
                    , since <Day time={`${goal.since}T00:00:00`} />
                  </p>
                  {count !== null && (
                    <div
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line"
                    >
                      <div
                        className="h-full rounded-full bg-mint"
                        style={{
                          width: `${String(Math.min(100, (count / goal.target) * 100))}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
                <IconButton
                  icon={Trash2}
                  side="left"
                  label={`Remove goal: ${GOAL_KINDS[goal.kind]}`}
                  onClick={() => {
                    removeMilestone(goal);
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      {adding ? (
        <GoalForm
          onCancel={() => {
            setAdding(false);
          }}
          onAdd={async (goal) => {
            const saved = await saveMilestone({
              ...goal,
              id: crypto.randomUUID(),
              login: report.login,
            });
            if (saved) setAdding(false);
          }}
        />
      ) : (
        goals.length === 0 && (
          <>
            <p className="text-[13px] leading-relaxed text-pretty text-muted">
              Set something to work towards, such as three merged pull requests.
              Goals stay in this browser.
            </p>
            <Button
              className="mt-3"
              disabled={!library}
              onClick={() => {
                setAdding(true);
              }}
            >
              Set a goal
            </Button>
          </>
        )
      )}
    </Section>
  );
}

function GoalForm({
  onAdd,
  onCancel,
}: {
  onAdd: (goal: {
    kind: GoalKind;
    target: number;
    since: string;
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const today = localDate(new Date());
  return (
    <form
      className="space-y-3 border-t border-line pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void onAdd({
          kind: form.get('kind') as GoalKind,
          target: Number(form.get('target')),
          since: form.get('since') as string,
        });
      }}
    >
      <label className="block">
        <Label>Count</Label>
        <Select name="kind" className="w-full" defaultValue="merged">
          {Object.entries(GOAL_KINDS).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </Select>
      </label>
      <div className="flex gap-3">
        <label className="block w-24">
          <Label>Target</Label>
          <input
            name="target"
            type="number"
            min={1}
            max={1000}
            required
            defaultValue={3}
            className={`${FIELD} min-h-9 px-3`}
          />
        </label>
        <label className="block flex-1">
          <Label>Opened since</Label>
          <input
            name="since"
            type="date"
            max={today}
            required
            defaultValue={today}
            className={`${FIELD} min-h-9 px-3`}
          />
        </label>
      </div>
      <div className="flex gap-2">
        <Button type="submit">Set goal</Button>
        <Button look="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Saves a file made in this page. Nothing is uploaded. */
export function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Export({ report }: { report: ActivityReport }) {
  const name = `${report.login}-${report.period}`;
  return (
    <Section title="Export">
      <p className="text-[13px] leading-relaxed text-pretty text-muted">
        Saves what is loaded here, with a link to every source.
      </p>
      <div className="mt-3 flex gap-2">
        <Button
          onClick={() => {
            // The mark at the start makes spreadsheets read the file as UTF-8.
            download(`${name}.csv`, 'text/csv', `\uFEFF${toCsv(report)}`);
          }}
        >
          CSV table
        </Button>
        <Button
          onClick={() => {
            download(`${name}.json`, 'application/json', toJson(report));
          }}
        >
          JSON
        </Button>
      </div>
    </Section>
  );
}
