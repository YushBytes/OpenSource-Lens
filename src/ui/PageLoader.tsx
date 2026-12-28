import type { ReactNode } from 'react';
import type { PageData } from '@/lib/github/load';
import type { GitHubPage } from '@/lib/page';
import { explainError } from './format';
import { useRequest } from './hooks';
import {
  Ago,
  Button,
  ErrorNotice,
  Loading,
  Notice,
  Panel,
  TextButton,
} from './parts';

/** Loads one GitHub page and shows its loading, error, saved-copy and ready states. */
export function PageLoader({
  page,
  account,
  children,
}: {
  page: GitHubPage;
  account: string;
  children: (data: PageData) => ReactNode;
}) {
  const { state, refresh } = useRequest<{
    type: 'page.load';
    page: GitHubPage;
    force: boolean;
  }>({ type: 'page.load', page }, account);
  if (state.status === 'loading')
    return (
      <Panel>
        <Loading label="Loading from GitHub" rows={3} />
      </Panel>
    );
  if (state.status === 'error') {
    return (
      <Panel className="space-y-3 p-4">
        <ErrorNotice error={state.error} />
        {state.error.code !== 'not_found' && (
          <Button onClick={refresh}>Try again</Button>
        )}
      </Panel>
    );
  }
  const { data, fetchedAt, stale } = state.value;
  return (
    <>
      {stale && (
        <div className="mb-3">
          <Notice title="Showing a saved copy">
            {explainError(stale).title}. {explainError(stale).advice}
          </Notice>
        </div>
      )}
      {children(data)}
      <p className="mt-3 flex items-baseline justify-between gap-4 px-1 text-xs text-muted">
        <span>
          Loaded <Ago time={fetchedAt} />
        </span>
        <TextButton onClick={refresh} disabled={state.refreshing}>
          {state.refreshing ? 'Refreshing' : 'Refresh'}
        </TextButton>
      </p>
    </>
  );
}
