import { ArrowRight, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { NO_FILTERS, toParams, type Filters } from '@/lib/github/search';
import { EMPTY_PROFILE, LEVELS, type Level, type Profile } from '@/lib/library';
import {
  askedFor,
  hasPreferences,
  type Recommendation,
  type SignalKind,
} from '@/lib/recommend';
import { CATEGORIES } from '@/lib/topics';
import { ChipOption, OptionGroup, toggle } from '../fields';
import { explainError, formatCount } from '../format';
import { useLibrary } from '../library';
import {
  Ago,
  Button,
  ErrorNotice,
  LensField,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Proportions,
} from '../parts';
import {
  Evidence,
  NoRecommendations,
  RepositoryItem,
  SavedElsewhere,
  SIGNAL_COLORS,
  useRecommendations,
} from '../Repositories';

export function Home({ scope, guest }: { scope: string; guest: boolean }) {
  const { library } = useLibrary();
  if (!library) {
    return (
      <Panel>
        <Loading label="Reading your preferences" rows={4} />
      </Panel>
    );
  }
  const { profile } = library;
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
      {hasPreferences(profile) ? (
        <ForYou scope={scope} profile={profile} />
      ) : (
        <QuickStart />
      )}
      <aside className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
        {hasPreferences(profile) && <ProfileSummary profile={profile} />}
        <SavedSummary guest={guest} />
        <Presets profile={profile ?? EMPTY_PROFILE} />
      </aside>
    </div>
  );
}

function ForYou({ scope, profile }: { scope: string; profile: Profile }) {
  const { state, refresh } = useRecommendations(scope, profile);
  const [shown, setShown] = useState(8);
  if (state.status === 'loading') {
    return (
      <Panel>
        <Loading label="Finding repositories" rows={5} />
      </Panel>
    );
  }
  if (state.status === 'error') {
    return (
      <Panel className="space-y-3 p-5">
        <ErrorNotice error={state.error} />
        <Button onClick={refresh}>Try again</Button>
      </Panel>
    );
  }
  const result = state.value;
  if (!result || result.items.length === 0) {
    return (
      <Panel>
        <NoRecommendations />
      </Panel>
    );
  }
  return (
    <section aria-labelledby="for-you">
      <Panel className="mb-3.5 p-5">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h2
              id="for-you"
              className="text-lg leading-tight font-semibold tracking-tight"
            >
              For you
            </h2>
            <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-pretty text-muted">
              {formatCount(result.compared)} repositories from GitHub, ordered
              by how much of what you asked for they meet, then by latest push.
              Stars do not affect the order.
            </p>
          </div>
          <Button onClick={refresh} disabled={state.refreshing}>
            <RefreshCw
              aria-hidden="true"
              className={`size-3.5 ${state.refreshing ? 'animate-spin' : ''}`}
            />
            {state.refreshing ? 'Refreshing' : 'Refresh'}
          </Button>
        </div>
        <Coverage items={result.items} profile={profile} />
      </Panel>
      {result.stale ? (
        <div className="mb-3">
          <Notice title="Showing saved recommendations">
            {explainError(result.stale).title}. Found{' '}
            <Ago time={result.fetchedAt} />.
          </Notice>
        </div>
      ) : (
        result.failedSearches > 0 && (
          <div className="mb-3">
            <Notice title="Some searches did not finish">
              {result.failedSearches} of {result.searches} failed, so good
              matches may be missing.
            </Notice>
          </div>
        )
      )}
      <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {result.items.slice(0, shown).map((item) => (
          <li key={item.repository.id}>
            <Panel className="h-full">
              <RepositoryItem repository={item.repository}>
                <Evidence asked={askedFor(profile)} signals={item.signals} />
              </RepositoryItem>
            </Panel>
          </li>
        ))}
      </ul>
      {shown < result.items.length && (
        <Button
          className="mt-4"
          onClick={() => {
            setShown((n) => n + 8);
          }}
        >
          Show more
        </Button>
      )}
    </section>
  );
}

const SIGNAL_NAMES: Record<SignalKind, string> = {
  language: 'Language',
  interest: 'Interests',
  category: 'Kind of project',
  opportunity: 'Asking for help',
  activity: 'Recent pushes',
};

/** How many of the recommendations meet each thing asked for. Also the key to their colors. */
function Coverage({
  items,
  profile,
}: {
  items: Recommendation[];
  profile: Profile;
}) {
  return (
    <ul
      aria-label="How many recommendations meet each thing you asked for"
      className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2.5"
    >
      {askedFor(profile).map((kind) => (
        <li
          key={kind}
          className="flex items-center gap-3 rounded-control bg-sunken p-2.5 shadow-field"
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised shadow-control"
          >
            <span
              className={`size-2.5 rotate-45 rounded-[2px] ${SIGNAL_COLORS[kind]}`}
            />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted">{SIGNAL_NAMES[kind]}</p>
            <p className="text-base leading-tight font-semibold tabular-nums">
              {
                items.filter((i) => i.signals.some((s) => s.kind === kind))
                  .length
              }{' '}
              <span className="text-xs font-normal text-muted">
                of {items.length}
              </span>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const STARTERS = [
  'JavaScript',
  'TypeScript',
  'Python',
  'Go',
  'Rust',
  'Java',
  'C#',
  'C++',
  'PHP',
  'Ruby',
  'Swift',
  'Kotlin',
];

/** Three questions are enough for useful results. Everything else can wait. */
function QuickStart() {
  const { setProfile } = useLibrary();
  const [profile, setLocal] = useState<Profile>(EMPTY_PROFILE);
  return (
    <Panel className="relative overflow-hidden p-5 sm:p-7">
      <LensField className="pointer-events-none absolute -top-20 -right-20 hidden size-64 xl:block" />
      <h2 className="max-w-sm text-xl leading-snug font-semibold tracking-tight text-balance">
        Find projects that fit how you work
      </h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-pretty text-muted">
        Your answers stay in this browser. They decide which repositories are
        looked up on GitHub, and every result says why it is there.
      </p>
      <form
        className="mt-7 max-w-xl space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void setProfile(profile);
        }}
      >
        <OptionGroup legend="Languages you use" hint="Up to 5">
          {STARTERS.map((name) => {
            const checked = profile.languages.includes(name);
            return (
              <ChipOption
                key={name}
                checked={checked}
                onChange={(on) => {
                  if (on && profile.languages.length >= 5) return;
                  setLocal({
                    ...profile,
                    languages: toggle(profile.languages, name, on),
                  });
                }}
              >
                {name}
              </ChipOption>
            );
          })}
        </OptionGroup>
        <OptionGroup legend="Kinds of project">
          {Object.entries(CATEGORIES).map(([key, { name }]) => {
            const id = key as keyof typeof CATEGORIES;
            return (
              <ChipOption
                key={id}
                checked={profile.categories.includes(id)}
                onChange={(on) => {
                  setLocal({
                    ...profile,
                    categories: toggle(profile.categories, id, on),
                  });
                }}
              >
                {name}
              </ChipOption>
            );
          })}
        </OptionGroup>
        <LevelPicker
          level={profile.level}
          onChange={(level) => {
            setLocal({ ...profile, level });
          }}
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="submit"
            look="primary"
            size="md"
            disabled={!hasPreferences(profile)}
          >
            Show my matches
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
          <LinkButton look="quiet" size="md" href="#/preferences">
            All preferences
          </LinkButton>
        </div>
      </form>
    </Panel>
  );
}

export function LevelPicker({
  level,
  onChange,
}: {
  level: Level;
  onChange: (level: Level) => void;
}) {
  return (
    <OptionGroup legend="Experience with open source">
      {Object.entries(LEVELS).map(([key, name]) => (
        <ChipOption
          key={key}
          type="radio"
          name="level"
          checked={level === key}
          onChange={() => {
            onChange(key as Level);
          }}
        >
          {name}
        </ChipOption>
      ))}
    </OptionGroup>
  );
}

function ProfileSummary({ profile }: { profile: Profile }) {
  const terms = [
    ...profile.languages,
    ...profile.topics,
    ...profile.categories.map((id) => CATEGORIES[id].name),
  ];
  return (
    <Panel className="p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-base font-semibold">Matching against</h2>
        <LinkButton look="quiet" href="#/preferences" className="-my-1 -mr-2">
          Edit
        </LinkButton>
      </div>
      <ul className="flex flex-wrap gap-1">
        {terms.map((term) => (
          <li
            key={term}
            className="rounded-[7px] bg-sunken px-2 py-1 text-xs font-medium shadow-field"
          >
            {term}
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-xs text-muted">{LEVELS[profile.level]}</p>
    </Panel>
  );
}

function SavedSummary({ guest }: { guest: boolean }) {
  const { library } = useLibrary();
  const saved = library?.saved ?? [];
  const languages = new Map<string, number>();
  for (const { repository } of saved) {
    const name = repository.language ?? 'No main language';
    languages.set(name, (languages.get(name) ?? 0) + 1);
  }
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Saved</h2>
        {saved.length > 0 && (
          <LinkButton look="quiet" href="#/saved" className="-my-1 -mr-2">
            View all
          </LinkButton>
        )}
      </div>
      {saved.length === 0 ? (
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          Repositories you save appear here, and in the popup and side panel.
        </p>
      ) : (
        <>
          <p className="mt-1 mb-3 text-2xl font-semibold tracking-tight tabular-nums">
            {formatCount(saved.length)}{' '}
            <span className="text-[13px] font-normal tracking-normal text-muted">
              {saved.length === 1 ? 'repository' : 'repositories'} by language
            </span>
          </p>
          <Proportions parts={[...languages]} />
        </>
      )}
      <div className="mt-3 empty:hidden">
        <SavedElsewhere guest={guest} />
      </div>
    </Panel>
  );
}

const ownLanguage = ({ languages }: Profile): Filters => ({
  ...NO_FILTERS,
  languages: languages.slice(0, 1),
});

export const firstIssues = (profile: Profile): Filters => ({
  ...ownLanguage(profile),
  goodFirstIssues: true,
  activity: 'month',
});

function Presets({ profile }: { profile: Profile }) {
  const language = profile.languages[0];
  const own = ownLanguage(profile);
  const suffix = language ? ` in ${language}` : '';
  const presets: [string, Filters][] = [
    [`Good first issues${suffix}`, firstIssues(profile)],
    [
      `Asking for help${suffix}`,
      { ...own, helpWanted: true, activity: 'month', sort: 'help' },
    ],
    [
      `Small and active${suffix}`,
      { ...own, minStars: 50, maxStars: 1000, activity: 'week' },
    ],
  ];
  return (
    <Panel className="p-4 pb-2">
      <h2 className="mb-1 text-base font-semibold">Start from a search</h2>
      <ul>
        {presets.map(([name, filters]) => (
          <li key={name} className="border-t border-line first:border-0">
            <a
              href={`#/search?${toParams(filters).toString()}`}
              className="group flex items-center justify-between gap-3 rounded-md py-2 text-[13px] font-medium"
            >
              {name}
              <ArrowRight
                aria-hidden="true"
                className="size-3.5 text-muted transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
