import {
  Bookmark,
  CircleDot,
  GitFork,
  Microscope,
  Scale,
  Star,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { HAS_SERVICE } from '@/lib/config';
import type { RepositorySummary } from '@/lib/github/schemas';
import type { Profile } from '@/lib/library';
import type { IssueSignalKind } from '@/lib/match';
import { askedFor, hasPreferences, type SignalKind } from '@/lib/recommend';
import { formatCompact } from './format';
import { useRequest } from './hooks';
import { useLibrary } from './library';
import {
  Ago,
  Button,
  EmptyState,
  ErrorNotice,
  LinkButton,
  Loading,
  Notice,
  Tooltip,
} from './parts';
import { researchPath, workspaceUrl } from './workspace/address';

export function SaveButton({
  repository,
  labelled = false,
}: {
  repository: RepositorySummary;
  labelled?: boolean;
}) {
  const { library, save, remove } = useLibrary();
  const saved =
    library?.saved.some((s) => s.repository.id === repository.id) ?? false;
  const change = () => {
    (saved ? remove : save)(repository);
  };
  const icon = (
    <Bookmark
      aria-hidden="true"
      className={`size-4 transition-[fill,transform] duration-200 ${saved ? 'scale-105 fill-current' : 'fill-transparent'}`}
    />
  );
  if (labelled) {
    return (
      <Button aria-pressed={saved} disabled={!library} onClick={change}>
        {icon}
        {saved ? 'Saved' : 'Save'}
      </Button>
    );
  }
  return (
    <Tooltip text={saved ? 'Remove from saved' : 'Save'} side="left">
      <Button
        look="quiet"
        size="icon"
        aria-label={`Save ${repository.full_name}`}
        aria-pressed={saved}
        disabled={!library}
        onClick={change}
        className={saved ? 'text-ink' : ''}
      >
        {icon}
      </Button>
    </Tooltip>
  );
}

export const SIGNAL_COLORS: Record<SignalKind | IssueSignalKind, string> = {
  language: 'bg-lilac',
  interest: 'bg-mint',
  category: 'bg-rose',
  opportunity: 'bg-amber',
  activity: 'bg-azure',
  free: 'bg-ink',
  quiet: 'bg-rose',
};

/** One segment for each kind of thing the person asked for, filled when there is proof of it. */
export function Evidence({
  asked,
  signals,
  label = 'Why this is recommended',
}: {
  asked: (SignalKind | IssueSignalKind)[];
  signals: { kind: SignalKind | IssueSignalKind; reason: string }[];
  label?: string;
}) {
  const found = new Set(signals.map(({ kind }) => kind));
  return (
    <div>
      <div className="flex items-center gap-2.5">
        <div aria-hidden="true" className="flex h-1.5 flex-1 gap-0.5">
          {asked.map((kind) => (
            <span
              key={kind}
              className={`flex-1 rounded-full ${found.has(kind) ? SIGNAL_COLORS[kind] : 'bg-line'}`}
            />
          ))}
        </div>
        <p className="text-xs text-muted tabular-nums">
          {found.size} of {asked.length} matched
        </p>
      </div>
      <ul
        aria-label={label}
        className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-xs"
      >
        {signals.map(({ kind, reason }) => (
          <li key={kind} className="flex items-baseline gap-1.5">
            <span
              aria-hidden="true"
              className={`size-1.75 shrink-0 translate-y-px rounded-[2px] ${SIGNAL_COLORS[kind]}`}
            />
            {reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Meta({
  icon,
  children,
}: {
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-1 [&>svg]:size-3.25">
      {icon}
      {children}
    </li>
  );
}

const licenseName = ({ license }: RepositorySummary) =>
  license?.spdx_id === 'NOASSERTION'
    ? 'Other license'
    : (license?.spdx_id ?? license?.name ?? 'No license found');

export function RepositoryItem({
  repository,
  compact = false,
  children,
}: {
  repository: RepositorySummary;
  compact?: boolean;
  children?: ReactNode;
}) {
  const [owner = '', name = ''] = repository.full_name.split('/');
  return (
    <article className={`flex h-full flex-col ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex items-start gap-2.5">
        <img
          src={`${repository.owner.avatar_url}&s=64`}
          alt=""
          loading="lazy"
          className="mt-0.5 size-7 rounded-lg bg-white"
        />
        <h3 className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-xs text-muted">{owner}</span>
          <a
            href={repository.html_url}
            target="_blank"
            rel="noreferrer"
            className="rounded-sm text-[15px] font-semibold wrap-anywhere decoration-ink/30 underline-offset-[3px] hover:underline"
          >
            {name}
          </a>
        </h3>
        <div className="-mt-0.5 -mr-1 flex">
          <Tooltip text="Research" side="left">
            <LinkButton
              look="quiet"
              size="icon"
              aria-label={`Research ${repository.full_name}`}
              href={workspaceUrl(researchPath(repository.full_name))}
              target={compact ? '_blank' : undefined}
            >
              <Microscope aria-hidden="true" className="size-4" />
            </LinkButton>
          </Tooltip>
          <SaveButton repository={repository} />
        </div>
      </div>
      <p
        className={`mt-2 text-[13px] leading-normal text-pretty wrap-anywhere text-muted ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}
      >
        {repository.description ?? 'No description'}
      </p>
      <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
        <Meta>
          <span className="font-medium text-ink">
            {repository.language ?? 'No main language'}
          </span>
        </Meta>
        <Meta icon={<Star aria-hidden="true" />}>
          <span className="sr-only">Stars: </span>
          {formatCompact(repository.stargazers_count)}
        </Meta>
        {!compact && (
          <>
            <Meta icon={<GitFork aria-hidden="true" />}>
              <span className="sr-only">Forks: </span>
              {formatCompact(repository.forks_count)}
            </Meta>
            <Meta icon={<CircleDot aria-hidden="true" />}>
              {formatCompact(repository.open_issues_count)} open
              <span className="sr-only"> issues and pull requests</span>
            </Meta>
            <Meta icon={<Scale aria-hidden="true" />}>
              {licenseName(repository)}
            </Meta>
          </>
        )}
        {repository.pushed_at && (
          <Meta>
            Pushed <Ago time={repository.pushed_at} />
          </Meta>
        )}
      </ul>
      {children && <div className="mt-auto pt-3.5">{children}</div>}
    </article>
  );
}

/** The current account's recommendations, asked for again when its preferences change. */
export function useRecommendations(account: string, profile: Profile | null) {
  return useRequest<{ type: 'discover.recommend'; force: boolean }>(
    { type: 'discover.recommend' },
    `${account} ${JSON.stringify(profile)}`,
  );
}

/** Recommendations for the popup and the side panel. */
export function QuickRecommendations({
  account,
  count,
}: {
  account: string;
  count: number;
}) {
  const { library } = useLibrary();
  if (!library) return <Loading label="Reading your preferences" rows={3} />;
  if (!hasPreferences(library.profile)) {
    return (
      <EmptyState
        title="Tell us what you work with"
        action={
          <LinkButton
            look="primary"
            href={workspaceUrl('/preferences')}
            target="_blank"
          >
            Set preferences
          </LinkButton>
        }
      >
        Choose languages and interests to get repositories that fit, with the
        reason for each one.
      </EmptyState>
    );
  }
  return (
    <QuickList account={account} profile={library.profile} count={count} />
  );
}

function QuickList({
  account,
  profile,
  count,
}: {
  account: string;
  profile: Profile;
  count: number;
}) {
  const { state, refresh } = useRecommendations(account, profile);
  if (state.status === 'loading') {
    return <Loading label="Finding repositories" rows={3} />;
  }
  if (state.status === 'error') {
    return (
      <div className="space-y-3 p-4">
        <ErrorNotice error={state.error} />
        <Button onClick={refresh}>Try again</Button>
      </div>
    );
  }
  const items = state.value?.items ?? [];
  if (items.length === 0) return <NoRecommendations />;
  return (
    <ul className="animate-enter divide-y divide-line">
      {items.slice(0, count).map((item) => (
        <li key={item.repository.id}>
          <RepositoryItem repository={item.repository} compact>
            <Evidence asked={askedFor(profile)} signals={item.signals} />
          </RepositoryItem>
        </li>
      ))}
    </ul>
  );
}

export function NoRecommendations() {
  return (
    <EmptyState
      title="GitHub returned nothing for these preferences"
      action={
        <LinkButton href={workspaceUrl('/preferences')} target="_blank">
          Change preferences
        </LinkButton>
      }
    >
      Fewer goals, or more languages and interests, will widen the search.
    </EmptyState>
  );
}

export function SavedList({ count }: { count: number }) {
  const { library } = useLibrary();
  if (!library) return <Loading label="Reading saved repositories" rows={3} />;
  if (library.saved.length === 0) return <NothingSaved />;
  return (
    <ul className="animate-enter divide-y divide-line">
      {library.saved.slice(0, count).map(({ repository }) => (
        <li key={repository.id}>
          <RepositoryItem repository={repository} compact />
        </li>
      ))}
    </ul>
  );
}

export function NothingSaved() {
  return (
    <EmptyState
      title="Nothing saved yet"
      action={
        <LinkButton href={workspaceUrl('/search')} target="_blank">
          Find repositories
        </LinkButton>
      }
    >
      Save a repository from any list, or while you look at it on GitHub, to
      come back to it here.
    </EmptyState>
  );
}

/** Explains why a collection looks empty after the account changes. */
export function SavedElsewhere({ guest }: { guest: boolean }) {
  const { library, importGuest } = useLibrary();
  if (!library) return null;
  const { elsewhere } = library;
  const name = (count: number) =>
    count === 1 ? '1 repository' : `${String(count)} repositories`;
  if (HAS_SERVICE && guest && elsewhere.accounts > 0) {
    return (
      <Notice title={`${name(elsewhere.accounts)} saved while connected`}>
        Each account has its own collection. Connect GitHub to see yours again.
      </Notice>
    );
  }
  if (!guest && elsewhere.guest > 0 && library.saved.length === 0) {
    return (
      <Notice title={`${name(elsewhere.guest)} saved as a guest`}>
        <p>Copy them, and your guest preferences, to this account?</p>
        <Button className="mt-2" onClick={importGuest}>
          Copy to this account
        </Button>
      </Notice>
    );
  }
  return null;
}
