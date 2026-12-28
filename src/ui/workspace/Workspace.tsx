import {
  Bell,
  Bookmark,
  ChartNoAxesColumn,
  CircleDot,
  Compass,
  GitPullRequest,
  Microscope,
  Search as SearchIcon,
  Settings as SettingsIcon,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fromParams, NO_FILTERS, toParams } from '@/lib/github/search';
import { hasPreferences } from '@/lib/recommend';
import { navigate, useAccount, useHash, type AccountControls } from '../hooks';
import { useLibrary } from '../library';
import { LinkButton, Mark, Tooltip } from '../parts';
import { ActivityPage } from './ActivityPage';
import { Home } from './Home';
import { InboxPage } from './InboxPage';
import { IssuePage } from './IssuePage';
import { IssuesPage } from './IssuesPage';
import { PlanPage } from './PlanPage';
import { PortfolioPage } from './PortfolioPage';
import { Preferences } from './Preferences';
import { ResearchPage } from './ResearchPage';
import { ReviewPage } from './ReviewPage';
import { Saved } from './Saved';
import { SearchBox } from './SearchBox';
import { SearchPage } from './SearchPage';
import { Settings } from './Settings';

const PAGES = {
  '/': { name: 'Discover', icon: Compass },
  '/search': { name: 'Search', icon: SearchIcon },
  '/issues': { name: 'Issues', icon: CircleDot },
  '/issue': { name: 'Issue', icon: CircleDot },
  '/plan': { name: 'Plan', icon: CircleDot },
  '/repo': { name: 'Research', icon: Microscope },
  '/review': { name: 'Review', icon: GitPullRequest },
  '/activity': { name: 'Activity', icon: ChartNoAxesColumn },
  '/portfolio': { name: 'Portfolio', icon: ChartNoAxesColumn },
  '/inbox': { name: 'Inbox', icon: Bell },
  '/saved': { name: 'Saved', icon: Bookmark },
  '/preferences': { name: 'Preferences', icon: SlidersHorizontal },
  '/settings': { name: 'Settings', icon: SettingsIcon },
} satisfies Record<string, { name: string; icon: LucideIcon }>;
type Path = keyof typeof PAGES;
/** Pages reached from another page, which stays marked in the rail. */
const PARENTS: Partial<Record<Path, Path>> = {
  '/issue': '/issues',
  '/plan': '/issues',
  '/portfolio': '/activity',
  '/inbox': '/saved',
};

/** The full-page part of the extension. The options page opens it at Settings. */
export function Workspace({ start }: { start: Path }) {
  const hash = useHash();
  const [path = '', query = ''] = hash.split('?');
  const page: Path = path in PAGES ? (path as Path) : start;
  const controls = useAccount();
  const account = controls.state?.account;
  const scope = JSON.stringify(account);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    document.title = `${PAGES[page].name} - OpenSource Lens`;
    // Moves screen readers and the keyboard to the new page, but not on the first load.
    if (first.current) first.current = false;
    else main.current?.focus();
  }, [page]);

  return (
    <div className="flex min-h-dvh flex-col sm:flex-row">
      <Rail page={page} />
      <div className="relative isolate min-w-0 flex-1">
        <div
          aria-hidden="true"
          className="dots absolute inset-x-0 top-0 -z-10 h-128 mask-b-from-0%"
        />
        <header className="px-4 sm:px-7">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 py-5 sm:py-6">
            <h1 className="bg-canvas pr-4 text-[1.625rem] leading-none font-semibold tracking-tight">
              {PAGES[page].name}
            </h1>
            <div className="ml-auto flex w-full items-center gap-2.5 sm:w-auto">
              <GlobalSearch query={page === '/search' ? query : ''} />
              {page === '/' && <FirstIssueLink />}
              <InboxLink current={page === '/inbox'} />
              <AccountLink controls={controls} />
            </div>
          </div>
        </header>
        <div className="px-4 pb-12 sm:px-7">
          <main
            ref={main}
            tabIndex={-1}
            className="mx-auto max-w-6xl outline-none"
          >
            {account && (
              <div key={page} className="animate-enter">
                {page === '/' && (
                  <Home scope={scope} guest={account.status === 'guest'} />
                )}
                {page === '/search' && (
                  <SearchPage
                    scope={scope}
                    query={query}
                    limit={controls.state?.searchLimit ?? null}
                  />
                )}
                {page === '/issues' && (
                  <IssuesPage
                    scope={scope}
                    query={query}
                    limit={controls.state?.searchLimit ?? null}
                  />
                )}
                {page === '/issue' && <IssuePage scope={scope} query={query} />}
                {page === '/plan' && <PlanPage scope={scope} query={query} />}
                {page === '/review' && (
                  <ReviewPage scope={scope} query={query} />
                )}
                {page === '/repo' && (
                  <ResearchPage scope={scope} query={query} />
                )}
                {page === '/activity' && (
                  <ActivityPage
                    scope={scope}
                    query={query}
                    account={
                      account.status === 'connected' ? account.login : null
                    }
                  />
                )}
                {page === '/portfolio' && (
                  <PortfolioPage
                    scope={scope}
                    query={query}
                    account={
                      account.status === 'connected' ? account.login : null
                    }
                  />
                )}
                {page === '/inbox' && (
                  <InboxPage connected={account.status === 'connected'} />
                )}
                {page === '/saved' && (
                  <Saved guest={account.status === 'guest'} />
                )}
                {page === '/preferences' && (
                  <Preferences connected={account.status === 'connected'} />
                )}
                {page === '/settings' && <Settings controls={controls} />}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function Rail({ page }: { page: Path }) {
  return (
    <nav
      aria-label="Workspace"
      className="sticky top-0 z-30 flex items-center gap-1 bg-rail px-3 py-2 max-sm:gap-0 max-sm:px-1.5 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] text-on-rail sm:h-dvh sm:w-17 sm:flex-col sm:px-0 sm:py-5"
    >
      <span className="mr-3 max-sm:hidden [--color-action:white] [--color-on-action:#141516] sm:mr-0 sm:mb-6">
        <Mark className="size-8 sm:size-9" />
      </span>
      {(Object.keys(PAGES) as Path[])
        .filter((path) => !PARENTS[path])
        .map((path) => (
          <RailLink
            key={path}
            path={path}
            current={path === (PARENTS[page] ?? page)}
          />
        ))}
    </nav>
  );
}

function RailLink({ path, current }: { path: Path; current: boolean }) {
  const { name, icon: Icon } = PAGES[path];
  return (
    <span className={path === '/settings' ? 'ml-auto sm:mt-auto sm:ml-0' : ''}>
      <Tooltip text={name} side="right">
        <a
          href={`#${path}`}
          aria-label={name}
          aria-current={current ? 'page' : undefined}
          className={`grid size-10 place-items-center rounded-xl transition-[background-color,color] duration-150 focus-visible:outline-on-rail ${
            current
              ? 'bg-white/14 text-on-rail'
              : 'text-white/60 hover:bg-white/8 hover:text-on-rail'
          }`}
        >
          <Icon aria-hidden="true" className="size-4.75" strokeWidth={1.9} />
        </a>
      </Tooltip>
    </span>
  );
}

/** Searches from anywhere. On the search page it keeps the filters that are already set. */
function GlobalSearch({ query }: { query: string }) {
  const filters = fromParams(new URLSearchParams(query));
  return (
    <SearchBox
      key={filters.text}
      initial={filters.text}
      label="Search GitHub repositories"
      onSearch={(text) => {
        const next = { ...(query ? filters : NO_FILTERS), text, page: 1 };
        navigate(`/search?${toParams(next).toString()}`);
      }}
    />
  );
}

/** The main action of Discover. Until there are preferences, that is the form below. */
function FirstIssueLink() {
  const profile = useLibrary().library?.profile ?? null;
  if (!hasPreferences(profile)) return null;
  return (
    <LinkButton
      look="primary"
      size="md"
      href="#/issues"
      className="max-sm:hidden"
    >
      Find a first issue
    </LinkButton>
  );
}

/** Leads to what changed in watched things. The number is of changes that were not read. */
function InboxLink({ current }: { current: boolean }) {
  const unread =
    useLibrary().watching?.events.filter((e) => !e.read).length ?? 0;
  return (
    <a
      href="#/inbox"
      aria-label={unread > 0 ? `Inbox, ${String(unread)} unread` : 'Inbox'}
      aria-current={current ? 'page' : undefined}
      className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-control bg-raised px-3 text-[13px] font-medium tabular-nums shadow-control transition-colors duration-150 hover:bg-sunken"
    >
      <Bell aria-hidden="true" className="size-4" strokeWidth={1.9} />
      {unread > 0 && (unread > 99 ? '99+' : unread)}
    </a>
  );
}

function AccountLink({ controls }: { controls: AccountControls }) {
  const account = controls.state?.account;
  if (!account) return null;
  const connected = account.status === 'connected';
  return (
    <a
      href="#/settings"
      className="flex min-h-10 shrink-0 items-center gap-2 rounded-control bg-raised px-3 text-[13px] font-medium shadow-control transition-colors duration-150 hover:bg-sunken"
    >
      {connected ? (
        <Avatar key={account.login} login={account.login} />
      ) : (
        <span
          aria-hidden="true"
          className="size-2 rounded-full border-[1.5px] border-muted"
        />
      )}
      <span className="sr-only">Account: </span>
      {connected ? account.login : 'Guest'}
    </a>
  );
}

function Avatar({ login }: { login: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <span aria-hidden="true" className="size-2 rounded-full bg-mint" />;
  }
  return (
    <img
      src={`https://avatars.githubusercontent.com/${login}?s=64`}
      alt=""
      className="-ml-1 size-7 rounded-lg bg-white"
      onError={() => {
        setFailed(true);
      }}
    />
  );
}
