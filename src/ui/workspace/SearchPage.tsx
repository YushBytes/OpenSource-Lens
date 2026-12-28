import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as v from 'valibot';
import type { RateLimit } from '@/lib/github/client';
import {
  ACTIVITY,
  fromParams,
  isEmpty,
  Language,
  LICENSES,
  MAX_PAGE,
  NO_FILTERS,
  PAGE_SIZE,
  SORTS,
  toParams,
  Topic,
  type ActivityWindow,
  type Filters,
  type License,
  type Sort,
} from '@/lib/github/search';
import { LANGUAGES, TOPICS } from '@/lib/topics';
import { ChipInput, ChipOption, Label, OptionGroup, toggle } from '../fields';
import { explainError, formatClock, formatCount } from '../format';
import { navigate, useRequest } from '../hooks';
import {
  Ago,
  Button,
  EmptyState,
  ErrorNotice,
  FIELD,
  Loading,
  Notice,
  Panel,
  Select,
} from '../parts';
import { RepositoryItem } from '../Repositories';

const valid = (schema: typeof Language | typeof Topic) => (text: string) => {
  const parsed = v.safeParse(schema, text);
  return parsed.success ? parsed.output : null;
};
export const parseLanguage = valid(Language);
export const parseTopic = valid(Topic);

const go = (filters: Filters, options?: { replace: boolean }) => {
  navigate(`/search?${toParams(filters).toString()}`, options);
};

export function SearchPage({
  scope,
  query,
  limit,
}: {
  scope: string;
  query: string;
  limit: RateLimit | null;
}) {
  const filters = fromParams(new URLSearchParams(query));
  const [open, setOpen] = useState(false);
  const change = (part: Partial<Filters>) => {
    go({ ...filters, ...part, page: 1 }, { replace: true });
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
      {isEmpty(filters) ? (
        <Panel>
          <EmptyState title="Search all public repositories on GitHub">
            Type keywords above, or choose a filter. Topics narrow a search
            together. Several languages or licenses widen it.
          </EmptyState>
        </Panel>
      ) : (
        <Results filters={filters} scope={scope} limit={limit} />
      )}
    </div>
  );
}

function FilterPanel({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (part: Partial<Filters>) => void;
}) {
  return (
    <Panel className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Filters</h2>
        <Button
          look="quiet"
          className="-my-1 -mr-2"
          disabled={isEmpty({ ...filters, text: '' })}
          onClick={() => {
            onChange({ ...NO_FILTERS, text: filters.text, sort: filters.sort });
          }}
        >
          Clear
        </Button>
      </div>
      <ChipInput
        label="Languages"
        values={filters.languages}
        onChange={(languages) => {
          onChange({ languages });
        }}
        suggestions={LANGUAGES}
        parse={parseLanguage}
        max={5}
        invalid="That does not look like a language name."
      />
      <ChipInput
        label="Topics"
        values={filters.topics}
        onChange={(topics) => {
          onChange({ topics });
        }}
        suggestions={TOPICS}
        parse={parseTopic}
        max={5}
        invalid="Topics use letters, numbers and hyphens."
      />
      <OptionGroup legend="Contribution opportunities">
        <ChipOption
          checked={filters.goodFirstIssues}
          onChange={(goodFirstIssues) => {
            onChange({ goodFirstIssues });
          }}
        >
          Good first issues
        </ChipOption>
        <ChipOption
          checked={filters.helpWanted}
          onChange={(helpWanted) => {
            onChange({ helpWanted });
          }}
        >
          Help wanted
        </ChipOption>
      </OptionGroup>
      <StarRange
        key={`${String(filters.minStars)} ${String(filters.maxStars)}`}
        filters={filters}
        onChange={onChange}
      />
      <label className="block">
        <Label>Last push</Label>
        <Select
          className="w-full"
          value={filters.activity ?? ''}
          onChange={(event) => {
            onChange({
              activity: (event.target.value || null) as ActivityWindow | null,
            });
          }}
        >
          <option value="">Any time</option>
          {Object.entries(ACTIVITY).map(([key, { name }]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </Select>
      </label>
      <OptionGroup legend="License">
        {Object.entries(LICENSES).map(([key, name]) => (
          <ChipOption
            key={key}
            checked={filters.licenses.includes(key as License)}
            onChange={(on) => {
              onChange({
                licenses: toggle(filters.licenses, key as License, on),
              });
            }}
          >
            {name}
          </ChipOption>
        ))}
      </OptionGroup>
    </Panel>
  );
}

/** Applied on Enter or when leaving a box, not on each digit, to spare the search allowance. */
function StarRange({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (part: Partial<Filters>) => void;
}) {
  const [min, setMin] = useState(filters.minStars?.toString() ?? '');
  const [max, setMax] = useState(filters.maxStars?.toString() ?? '');
  const read = (text: string) => (/^\d{1,9}$/.test(text) ? Number(text) : null);
  const low = read(min);
  const high = read(max);
  const reversed = low !== null && high !== null && low > high;
  const apply = () => {
    if (reversed) return;
    if (low !== filters.minStars || high !== filters.maxStars) {
      onChange({ minStars: low, maxStars: high });
    }
  };
  const box = (label: string, text: string, set: (text: string) => void) => (
    <input
      inputMode="numeric"
      aria-label={label}
      aria-invalid={reversed}
      placeholder="Any"
      value={text}
      onChange={(event) => {
        set(event.target.value.replace(/\D/g, ''));
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') apply();
      }}
      className={`${FIELD} min-h-9 min-w-0 px-3 text-ink tabular-nums`}
    />
  );
  return (
    <fieldset
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) apply();
      }}
    >
      <legend className="w-full">
        <Label>Stars</Label>
      </legend>
      <div className="flex items-center gap-2 text-[13px] text-muted">
        {box('Minimum stars', min, setMin)}
        to
        {box('Maximum stars', max, setMax)}
      </div>
      {reversed && (
        <p role="alert" className="mt-1.5 text-xs">
          The first number must be the smaller one.
        </p>
      )}
    </fieldset>
  );
}

const PAUSE_MS = 400;

/** Waits for a pause in the clicking, so three quick filter changes cost one search. */
function useSettledFilters(filters: Filters) {
  const next = JSON.stringify(filters);
  const [settled, setSettled] = useState(next);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(next);
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [next]);
  return JSON.parse(settled) as Filters;
}

function Results({
  filters: current,
  scope,
  limit,
}: {
  filters: Filters;
  scope: string;
  limit: RateLimit | null;
}) {
  const filters = useSettledFilters(current);
  const { state, refresh } = useRequest<{
    type: 'discover.search';
    filters: Filters;
    force: boolean;
  }>({ type: 'discover.search', filters }, scope);
  const top = useRef<HTMLDivElement>(null);
  const waiting =
    state.status === 'loading' ||
    JSON.stringify(filters) !== JSON.stringify(current);
  const result = state.status === 'ready' ? state.value : null;
  const shown = result ?? (state.status === 'loading' ? state.previous : null);
  const pages = shown
    ? Math.min(MAX_PAGE, Math.ceil(shown.total / PAGE_SIZE))
    : 0;
  const turn = (page: number) => {
    go({ ...current, page });
    top.current?.scrollIntoView({ block: 'center' });
  };

  return (
    <section aria-label="Results" aria-busy={waiting}>
      <h2 className="sr-only">Results</h2>
      <div
        ref={top}
        className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2"
      >
        <p role="status" className="bg-canvas pr-3 text-sm">
          {shown && !waiting ? (
            <>
              <span className="font-semibold tabular-nums">
                {formatCount(shown.total)}
              </span>{' '}
              {shown.total === 1 ? 'repository' : 'repositories'}
              {shown.incomplete && ', partly counted'}
            </>
          ) : state.status === 'error' ? null : (
            'Searching GitHub'
          )}
        </p>
        <label className="flex items-center gap-2 bg-canvas pl-3 text-[13px] text-muted">
          Sort by
          <Select
            value={current.sort}
            onChange={(event) => {
              go(
                { ...current, sort: event.target.value as Sort, page: 1 },
                { replace: true },
              );
            }}
          >
            {Object.entries(SORTS).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <ActiveFilters filters={current} />
      {result?.stale && (
        <div className="mb-3">
          <Notice title="Showing a saved copy">
            {explainError(result.stale).title}.{' '}
            {explainError(result.stale).advice}
          </Notice>
        </div>
      )}
      {state.status === 'error' ? (
        <Panel className="space-y-3 p-4">
          <ErrorNotice error={state.error} />
          <Button onClick={refresh}>Try again</Button>
        </Panel>
      ) : !shown ? (
        <Panel>
          <Loading label="Searching GitHub" rows={6} />
        </Panel>
      ) : shown.repositories.length === 0 ? (
        <Panel>
          <EmptyState title="No repositories match">
            Remove a filter or try other words. Every topic you add must be
            present, so topics narrow a search the most.
          </EmptyState>
        </Panel>
      ) : (
        <Panel
          className={`transition-opacity duration-150 ${waiting ? 'opacity-50' : ''}`}
        >
          <ul className="divide-y divide-line">
            {shown.repositories.map((repository) => (
              <li key={repository.id}>
                <RepositoryItem repository={repository} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {shown && pages > 1 && (
        <nav
          aria-label="Result pages"
          className="mt-4 flex items-center justify-between gap-3 text-[13px]"
        >
          <Button
            disabled={current.page <= 1 || waiting}
            onClick={() => {
              turn(current.page - 1);
            }}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </Button>
          <p className="text-center text-muted tabular-nums">
            Page {current.page} of {pages}
            {shown.total > 1000 && ' (GitHub shows the first 1,000)'}
          </p>
          <Button
            disabled={current.page >= pages || waiting}
            onClick={() => {
              turn(current.page + 1);
            }}
          >
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </nav>
      )}
      <p className="mt-4 text-xs text-muted tabular-nums">
        {result && (
          <>
            Loaded <Ago time={result.fetchedAt} />.{' '}
          </>
        )}
        {limit &&
          `${formatCount(limit.remaining)} of ${formatCount(limit.limit)} searches left until ${formatClock(limit.resetAt)}.`}
      </p>
    </section>
  );
}

/** What is narrowing the results, removable without opening the filter panel. */
function ActiveFilters({ filters }: { filters: Filters }) {
  const change = (part: Partial<Filters>) => {
    go({ ...filters, ...part, page: 1 }, { replace: true });
  };
  const chips: [string, Partial<Filters>][] = [
    ...filters.languages.map((x): [string, Partial<Filters>] => [
      x,
      { languages: toggle(filters.languages, x, false) },
    ]),
    ...filters.topics.map((x): [string, Partial<Filters>] => [
      x,
      { topics: toggle(filters.topics, x, false) },
    ]),
    ...filters.licenses.map((x): [string, Partial<Filters>] => [
      LICENSES[x],
      { licenses: toggle(filters.licenses, x, false) },
    ]),
  ];
  if (filters.goodFirstIssues)
    chips.push(['Good first issues', { goodFirstIssues: false }]);
  if (filters.helpWanted) chips.push(['Help wanted', { helpWanted: false }]);
  if (filters.activity) {
    const { name } = ACTIVITY[filters.activity];
    chips.push([`Pushed in the ${name.toLowerCase()}`, { activity: null }]);
  }
  if (filters.minStars !== null || filters.maxStars !== null) {
    const { minStars: min, maxStars: max } = filters;
    const text =
      max === null
        ? `${formatCount(min ?? 0)} stars or more`
        : min === null
          ? `Up to ${formatCount(max)} stars`
          : `${formatCount(min)} to ${formatCount(max)} stars`;
    chips.push([text, { minStars: null, maxStars: null }]);
  }
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="mb-3 flex flex-wrap gap-1.5">
      {chips.map(([name, without]) => (
        <li key={name}>
          <button
            type="button"
            aria-label={`Remove filter: ${name}`}
            onClick={() => {
              change(without);
            }}
            className="flex min-h-7 animate-enter cursor-pointer items-center gap-1.5 rounded-lg bg-action px-2.5 text-xs font-medium text-on-action transition-opacity duration-150 hover:opacity-80"
          >
            {name}
            <X aria-hidden="true" className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
