import { LayoutGrid, Settings } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ConnectionStatus, openSettings } from './Connection';
import { useAccount, useActivePage, type AccountControls } from './hooks';
import { useLibrary } from './library';
import { EmptyState, IconButton, LinkButton, Mark, Panel, Tabs } from './parts';
import {
  QuickRecommendations,
  SavedElsewhere,
  SavedList,
} from './Repositories';
import type { GitHubPage } from '@/lib/page';
import { workspaceUrl } from './workspace/address';
import { SearchBox } from './workspace/SearchBox';

const TABS = { page: 'This page', forYou: 'For you', saved: 'Saved' };
type Tab = keyof typeof TABS;

const openWorkspace = (path: string) => {
  window.open(workspaceUrl(path), '_blank');
};

/** The frame shared by the popup and the side panel, which differ in the details they show. */
export function Companion({
  count,
  className = '',
  renderPage,
}: {
  /** How many repositories each list shows before linking to the workspace. */
  count: number;
  className?: string;
  renderPage: (page: GitHubPage, account: string) => ReactNode;
}) {
  const page = useActivePage();
  const controls = useAccount();
  const account = controls.state?.account;
  const [chosen, setChosen] = useState<Tab | null>(null);
  const supported = page !== undefined && page && page !== 'unsupported';
  const tab = chosen ?? 'page';

  return (
    <div className={`flex flex-col ${className}`}>
      <header className="flex items-center gap-2 px-4 pt-3.5 pb-3">
        <Mark className="size-7" />
        <span className="text-[15px] font-semibold tracking-tight">
          OpenSource Lens
        </span>
        <span className="ml-auto flex">
          <IconButton
            icon={LayoutGrid}
            label="Open workspace"
            onClick={() => {
              openWorkspace('/');
            }}
          />
          <IconButton icon={Settings} label="Settings" onClick={openSettings} />
        </span>
      </header>
      <main className="flex-1 px-3">
        <Tabs label="View" tabs={TABS} selected={tab} onSelect={setChosen}>
          <div key={tab} className="animate-enter pt-3 pb-3">
            {tab === 'page' &&
              account &&
              (supported
                ? renderPage(page, JSON.stringify(account))
                : page !== undefined && (
                    <NoPage onGitHub={page === 'unsupported'} />
                  ))}
            {tab === 'forYou' && account && (
              <ForYou count={count} controls={controls} />
            )}
            {tab === 'saved' && (
              <SavedTab count={count} guest={account?.status === 'guest'} />
            )}
          </div>
        </Tabs>
      </main>
      <footer className="sticky bottom-0 border-t border-line bg-surface px-4 py-3">
        <ConnectionStatus controls={controls} />
      </footer>
    </div>
  );
}

function ForYou({
  count,
  controls,
}: {
  count: number;
  controls: AccountControls;
}) {
  return (
    <div className="space-y-3">
      <h1 className="sr-only">Recommended for you</h1>
      <SearchBox
        label="Search GitHub repositories"
        onSearch={(text) => {
          openWorkspace(
            `/search?${new URLSearchParams({ q: text }).toString()}`,
          );
        }}
      />
      <Panel>
        <h2 className="sr-only">Recommendations</h2>
        <QuickRecommendations
          account={JSON.stringify(controls.state?.account)}
          count={count}
        />
      </Panel>
      <WorkspaceLink path="/">Open Discover</WorkspaceLink>
    </div>
  );
}

function SavedTab({ count, guest }: { count: number; guest: boolean }) {
  const total = useLibrary().library?.saved.length ?? 0;
  return (
    <div className="space-y-3">
      <h1 className="sr-only">Saved repositories</h1>
      <SavedElsewhere guest={guest} />
      <Panel>
        <h2 className="sr-only">Recently saved</h2>
        <SavedList count={count} />
      </Panel>
      {total > 0 && (
        <WorkspaceLink path="/saved">
          {total > count
            ? `View all ${String(total)}`
            : 'Search and sort saved'}
        </WorkspaceLink>
      )}
    </div>
  );
}

function WorkspaceLink({
  path,
  children,
}: {
  path: string;
  children: ReactNode;
}) {
  return (
    <LinkButton
      size="md"
      className="w-full"
      href={workspaceUrl(path)}
      target="_blank"
    >
      {children}
    </LinkButton>
  );
}

function NoPage({ onGitHub }: { onGitHub: boolean }) {
  return (
    <Panel>
      <EmptyState
        level="h1"
        title={
          onGitHub
            ? 'Nothing to describe on this GitHub page'
            : 'Open a page on GitHub'
        }
        action={
          <LinkButton look="primary" href={workspaceUrl('/')} target="_blank">
            Discover projects
          </LinkButton>
        }
      >
        Go to a public repository, issue, pull request or profile to see how
        active it is and what it expects from contributors.
      </EmptyState>
    </Panel>
  );
}
