import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  MessageSquare,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import * as v from 'valibot';
import type { RateLimit } from '@/lib/github/client';
import {
  fromIssueParams,
  ISSUE_SORTS,
  LabelName,
  NO_ISSUE_FILTERS,
  PER_REPOSITORY,
  SCOPES,
  startingFilters,
  toIssueParams,
  usedLanguages,
  type IssueFilters,
  type IssuePage as Page,
  type IssueSort,
  type Scope,
} from '@/lib/github/issues';
import type { IssueSummary } from '@/lib/github/schemas';
import { ACTIVITY, type ActivityWindow } from '@/lib/github/search';
import type { Profile } from '@/lib/library';
import { askedOfIssues, difficultyLabel } from '@/lib/match';
import { hasPreferences } from '@/lib/recommend';
import { LANGUAGES } from '@/lib/topics';
import { ChipInput, ChipOption, Label, OptionGroup } from '../fields';
import { explainError, formatClock, formatCount } from '../format';
import { navigate, useRequest } from '../hooks';
import { useLibrary } from '../library';
import {
  Ago,
  Button,
  EmptyState,
  ErrorNotice,
  FIELD,
  IconButton,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Select,
  TextButton,
} from '../parts';
import { Evidence, Meta } from '../Repositories';
import { issuePath } from './address';
import { IssueActivityLine } from './IssueActivity';
import { parseRepository } from './ResearchPage';
import { SearchBox } from './SearchBox';
import { parseLanguage } from './SearchPage';

const LABELS = [
  'good first issue',
  'help wanted',
  'bug',
  'documentation',
  'enhancement',
  'accessibility',
  'performance',
  'tests',
];
const parseLabel = (text: string) => {
  const parsed = v.safeParse(LabelName, text);
  return parsed.success ? parsed.output : null;
};

export function IssuesPage({
  scope,
  query,
  limit,
}: {
  scope: string;
  query: string;
  limit: RateLimit | null;
}) {
  const { library } = useLibrary();
  const [open, setOpen] = useState(false);
  if (!library) {
    return (
      <Panel>
        <Loading label="Reading your preferences" rows={5} />
      </Panel>
    );
  }
  const profile = hasPreferences(library.profile) ? library.profile : null;
  const filters = query
    ? fromIssueParams(new URLSearchParams(query))
    : startingFilters(profile);
  const change = (part: Partial<IssueFilters>) => {
    navigate(
      `/issues?${toIssueParams({ ...filters, page: 1, ...part }).toString()}`,
      { replace: !('page' in part) },
    );
  };
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div>
        <Button
          className="lg:hidden"
          aria-expanded={open}
          aria-controls="filters"
          onClick={() => {
            setOpen(!open);
          }}
        >
          <SlidersHorizontal aria-hidden="true" className="size-3.5" />
          Filters
        </Button>
        <div
          id="filters"
          className={`${open ? 'mt-3 block animate-enter' : 'hidden'} lg:mt-0 lg:block`}
        >
          <FilterPanel filters={filters} onChange={change} />
        </div>
      </div>
      <Results
        filters={filters}
        profile={profile}
        // What the answer depends on besides the filters themselves.
        scope={`${scope} ${JSON.stringify(profile)} ${filters.scope === 'saved' ? library.saved.map((s) => s.repository.id).join() : ''}`}
        limit={limit}
        onChange={change}
      />
    </div>
  );
}

function FilterPanel({
  filters,
  onChange,
}: {
  filters: IssueFilters;
  onChange: (part: Partial<IssueFilters>) => void;
}) {
  const window = (label: string, key: 'created' | 'updated') => (
    <label className="block">
      <Label>{label}</Label>
      <Select
        className="w-full"
        value={filters[key] ?? ''}
        onChange={(event) => {
          onChange({
            [key]: (event.target.value || null) as ActivityWindow | null,
          });
        }}
      >
        <option value="">Any time</option>
        {Object.entries(ACTIVITY).map(([id, { name }]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
    </label>
  );
  return (
    <Panel className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Filters</h2>
        <Button
          look="quiet"
          className="-my-1 -mr-2"
          onClick={() => {
            onChange({
              ...NO_ISSUE_FILTERS,
              scope: filters.scope,
              repo: filters.repo,
              sort: filters.sort,
            });
          }}
        >
          Clear
        </Button>
      </div>
      <OptionGroup legend="Look in">
        {(Object.keys(SCOPES) as Scope[]).map((key) => (
          <ChipOption
            key={key}
            type="radio"
            name="scope"
            checked={filters.scope === key}
            onChange={() => {
              onChange({ scope: key });
            }}
          >
            {SCOPES[key]}
          </ChipOption>
        ))}
      </OptionGroup>
      {filters.scope === 'repo' && (
        <RepositoryField
          key={filters.repo}
          name={filters.repo}
          onChange={(repo) => {
            onChange({ repo });
          }}
        />
      )}
      <ChipInput
        label="Labels, any of"
        values={filters.labels}
        onChange={(labels) => {
          onChange({ labels });
        }}
        suggestions={LABELS}
        parse={parseLabel}
        max={5}
        invalid="A label cannot contain quotes or commas."
      />
      {filters.scope !== 'repo' && (
        <ChipInput
          label="Languages, any of"
          values={filters.languages}
          onChange={(languages) => {
            onChange({ languages });
          }}
          suggestions={LANGUAGES}
          parse={parseLanguage}
          max={5}
          invalid="That does not look like a language name."
        />
      )}
      <OptionGroup legend="Status">
        <ChipOption
          checked={filters.unassigned}
          onChange={(unassigned) => {
            onChange({ unassigned });
          }}
        >
          No assignee
        </ChipOption>
        <ChipOption
          checked={filters.state === 'closed'}
          onChange={(closed) => {
            onChange({ state: closed ? 'closed' : 'open' });
          }}
        >
          Closed issues
        </ChipOption>
      </OptionGroup>
      {window('Last update', 'updated')}
      {window('Opened', 'created')}
      <p className="text-xs leading-relaxed text-muted">
        GitHub cannot filter issues by topic. Looking in recommended
        repositories uses your topics instead.
      </p>
    </Panel>
  );
}

function RepositoryField({
  name,
  onChange,
}: {
  name: string | null;
  onChange: (name: string | null) => void;
}) {
  const [text, setText] = useState(name ?? '');
  const [invalid, setInvalid] = useState(false);
  const apply = () => {
    const next = parseRepository(text);
    setInvalid(!next && text.trim() !== '');
    if (next && next !== name) onChange(next);
  };
  return (
    <label className="block">
      <Label>Repository</Label>
      <input
        placeholder="owner/name"
        value={text}
        aria-invalid={invalid}
        onChange={(event) => {
          setText(event.target.value);
          setInvalid(false);
        }}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === 'Enter') apply();
        }}
        className={`${FIELD} min-h-9 px-3`}
      />
      {invalid && (
        <span role="alert" className="mt-1.5 block text-xs">
          Write it like octocat/hello-world.
        </span>
      )}
    </label>
  );
}

function Results({
  filters,
  profile,
  scope,
  limit,
  onChange,
}: {
  filters: IssueFilters;
  profile: Profile | null;
  scope: string;
  limit: RateLimit | null;
  onChange: (part: Partial<IssueFilters>) => void;
}) {
  const { library } = useLibrary();
  const { state, refresh } = useRequest<{
    type: 'issues.search';
    filters: IssueFilters;
    force: boolean;
  }>({ type: 'issues.search', filters }, scope);
  const waiting = state.status === 'loading';
  const shown =
    state.status === 'ready'
      ? state.value
      : state.status === 'loading'
        ? state.previous
        : null;
  // Hides an issue at once when it is ignored, without another search.
  const hidden = new Set(
    library?.issues.filter((i) => i.mark === 'ignored').map((i) => i.issue.id),
  );
  const items = shown?.items.filter((item) => !hidden.has(item.issue.id)) ?? [];
  const asked = askedOfIssues(profile);
  return (
    <section aria-label="Results" aria-busy={waiting}>
      <h2 className="sr-only">Results</h2>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <SearchBox
          key={filters.text}
          initial={filters.text}
          label="Words in the issue"
          onSearch={(text) => {
            onChange({ text });
          }}
        />
        <label className="flex items-center gap-2 bg-canvas pl-3 text-[13px] text-muted">
          Sort by
          <Select
            value={filters.sort}
            onChange={(event) => {
              onChange({ sort: event.target.value as IssueSort });
            }}
          >
            {Object.entries(ISSUE_SORTS).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {state.status === 'error' ? (
        <Panel className="space-y-3 p-4">
          <ErrorNotice error={state.error} />
          <Button onClick={refresh}>Try again</Button>
        </Panel>
      ) : state.status === 'ready' && !state.value ? (
        <Panel>
          <NothingToSearch scope={filters.scope} />
        </Panel>
      ) : !shown ? (
        <Panel>
          <Loading label="Searching issues" rows={6} />
        </Panel>
      ) : (
        <>
          {shown.stale && (
            <div className="mb-3">
              <Notice title="Showing a saved copy">
                {explainError(shown.stale).title}.{' '}
                {explainError(shown.stale).advice}
              </Notice>
            </div>
          )}
          <Panel
            className={`transition-opacity duration-150 ${waiting ? 'opacity-50' : ''}`}
          >
            <Summary
              page={shown}
              listed={items.length}
              filters={filters}
              profile={profile}
              waiting={waiting}
              onChange={onChange}
            />
            {items.length === 0 ? (
              <EmptyState title="No issue to show">
                Remove a label, allow assigned issues, or look in more
                repositories.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {items.map(({ issue, repository, signals, activity }) => (
                  <li key={issue.id}>
                    <IssueItem issue={issue} repository={repository}>
                      <Evidence
                        asked={asked}
                        signals={signals}
                        label="Why this matches"
                      />
                      <IssueActivityLine
                        issue={issue}
                        repository={repository}
                        known={activity}
                      />
                    </IssueItem>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {shown.pages > 1 && (
            <nav
              aria-label="Result pages"
              className="mt-4 flex items-center justify-between gap-3 text-[13px]"
            >
              <Button
                disabled={filters.page <= 1 || waiting}
                onClick={() => {
                  onChange({ page: filters.page - 1 });
                }}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
                Previous
              </Button>
              <p className="text-center text-muted tabular-nums">
                Page {filters.page} of {shown.pages}
                {shown.total > 1000 && ' (GitHub shows the first 1,000)'}
              </p>
              <Button
                disabled={filters.page >= shown.pages || waiting}
                onClick={() => {
                  onChange({ page: filters.page + 1 });
                }}
              >
                Next
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </nav>
          )}
          <p className="mt-4 text-xs text-muted tabular-nums">
            Loaded <Ago time={shown.fetchedAt} />.{' '}
            <TextButton onClick={refresh}>Refresh</TextButton>{' '}
            {limit &&
              `${formatCount(limit.remaining)} of ${formatCount(limit.limit)} searches left until ${formatClock(limit.resetAt)}.`}
          </p>
        </>
      )}
    </section>
  );
}

const anyOf = (items: string[]) =>
  new Intl.ListFormat('en', { type: 'disjunction' }).format(items);

/** Every filter in words, because the panel that sets them is closed on narrow screens. */
function describe(filters: IssueFilters): string {
  const { scope, labels, created, updated } = filters;
  const languages = usedLanguages(filters);
  return [
    `${filters.state} issues`,
    scope === 'repo' ? `in ${filters.repo ?? 'one repository'}` : SCOPES[scope],
    filters.text.trim() && `with “${filters.text.trim()}”`,
    labels.length > 0
      ? `labeled ${anyOf(labels.map((l) => `“${l}”`))}`
      : 'any label',
    scope !== 'repo' &&
      (languages.length > 0 ? `mainly in ${anyOf(languages)}` : 'any language'),
    filters.unassigned ? 'no assignee' : 'assigned or not',
    updated && `updated: ${ACTIVITY[updated].name.toLowerCase()}`,
    created && `opened: ${ACTIVITY[created].name.toLowerCase()}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What was searched, how it is ordered and what was left out. */
function Summary({
  page,
  listed,
  filters,
  profile,
  waiting,
  onChange,
}: {
  page: Page;
  listed: number;
  filters: IssueFilters;
  profile: Profile | null;
  waiting: boolean;
  onChange: (part: Partial<IssueFilters>) => void;
}) {
  const mine = profile?.languages.slice(0, 5) ?? [];
  const notes = [
    filters.sort === 'match' &&
      'Ordered by how many kinds of match they have, then by latest update.',
    page.repeated > 0 &&
      `${formatCount(page.repeated)} more from the same projects are left out: each shows its best ${String(PER_REPOSITORY)}.`,
    page.ignored > 0 && `${formatCount(page.ignored)} hidden by you.`,
    page.skipped > 0 &&
      `${formatCount(page.skipped)} older repositories were not searched.`,
    page.incomplete && 'GitHub ran out of time, so some may be missing.',
  ].filter(Boolean);
  return (
    <div className="px-4 py-3.5">
      <p role="status" className="text-sm">
        {waiting ? (
          'Searching GitHub. Until it answers, the list below is from the filters before.'
        ) : (
          <>
            <span className="font-semibold tabular-nums">
              {formatCount(listed)}
            </span>{' '}
            shown of{' '}
            <span className="font-semibold tabular-nums">
              {formatCount(page.total)}
            </span>{' '}
            matching {page.total === 1 ? 'issue' : 'issues'}
            {page.searched !== null &&
              ` in ${page.searched === 1 ? '1 repository' : `${formatCount(page.searched)} repositories`}`}
          </>
        )}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-pretty wrap-anywhere">
        <span className="text-muted">Filters:</span> {describe(filters)}.{' '}
        {filters.scope === 'all' &&
          filters.languages.length === 0 &&
          mine.length > 0 && (
            <TextButton
              onClick={() => {
                onChange({ languages: mine });
              }}
            >
              Only {anyOf(mine)}
            </TextButton>
          )}
      </p>
      {notes.length > 0 && (
        <p className="mt-1 text-xs leading-relaxed text-pretty text-muted">
          {notes.join(' ')}
        </p>
      )}
    </div>
  );
}

function NothingToSearch({ scope }: { scope: Scope }) {
  if (scope === 'repo') {
    return (
      <EmptyState title="Which repository?">
        Write its name in the filters, like octocat/hello-world.
      </EmptyState>
    );
  }
  return scope === 'saved' ? (
    <EmptyState
      title="You have not saved a repository yet"
      action={<LinkButton href="#/search">Find repositories</LinkButton>}
    >
      Save the projects you care about, then look through all their issues at
      once.
    </EmptyState>
  ) : (
    <EmptyState
      title="No recommended repositories to look in"
      action={<LinkButton href="#/preferences">Set preferences</LinkButton>}
    >
      Choose languages and interests first. Issues then come from projects that
      fit them.
    </EmptyState>
  );
}

export function IssueItem({
  issue,
  repository,
  children,
}: {
  issue: IssueSummary;
  repository: string;
  children?: React.ReactNode;
}) {
  const difficulty = difficultyLabel(issue.labels);
  const labels = issue.labels.filter(Boolean);
  return (
    <article className="p-4">
      <div className="flex items-start gap-3">
        <h3 className="min-w-0 flex-1 leading-snug">
          <span className="block truncate text-xs text-muted">
            {repository} #{issue.number}
          </span>
          <a
            href={`#${issuePath(repository, issue.number)}`}
            className="rounded-sm text-[15px] font-semibold wrap-anywhere decoration-ink/30 underline-offset-[3px] hover:underline"
          >
            {issue.title}
          </a>
        </h3>
        <IssueMarks issue={issue} repository={repository} />
      </div>
      <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted tabular-nums">
        {issue.state === 'closed' && (
          <Meta>
            <span className="font-medium text-ink">Closed</span>
          </Meta>
        )}
        <Meta>
          Updated <Ago time={issue.updated_at} />
        </Meta>
        <Meta icon={<MessageSquare aria-hidden="true" />}>
          <span className="sr-only">Comments: </span>
          {formatCount(issue.comments)}
        </Meta>
        <Meta>
          {difficulty
            ? `Difficulty by label: ${difficulty}`
            : 'Difficulty not stated'}
        </Meta>
        {labels.slice(0, 4).map((label) => (
          <li
            key={label}
            className="rounded-md bg-sunken px-1.5 py-0.5 text-ink wrap-anywhere shadow-field"
          >
            <span className="sr-only">Label: </span>
            {label}
          </li>
        ))}
        {labels.length > 4 && <Meta>and {labels.length - 4} more labels</Meta>}
      </ul>
      {children && <div className="mt-3">{children}</div>}
    </article>
  );
}

function IssueMarks({
  issue,
  repository,
}: {
  issue: IssueSummary;
  repository: string;
}) {
  const { library, markIssue } = useLibrary();
  const mark = library?.issues.find((i) => i.issue.id === issue.id)?.mark;
  const toggle = (next: 'saved' | 'ignored') => () => {
    markIssue({ issue, repository }, mark === next ? null : next);
  };
  return (
    <div className="-mt-1 -mr-1.5 flex">
      <IconButton
        icon={EyeOff}
        side="left"
        label={mark === 'ignored' ? 'Show in results again' : 'Not for me'}
        aria-pressed={mark === 'ignored'}
        onClick={toggle('ignored')}
      />
      <IconButton
        icon={Bookmark}
        side="left"
        label={mark === 'saved' ? 'Remove from saved issues' : 'Save issue'}
        aria-pressed={mark === 'saved'}
        className={mark === 'saved' ? 'text-ink [&>svg]:fill-current' : ''}
        onClick={toggle('saved')}
      />
    </div>
  );
}
