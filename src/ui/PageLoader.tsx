import type { ReactNode } from 'react';
import type { PageData } from '@/lib/github/load';
import type { GitHubPage } from '@/lib/page';
import { explainError } from './format';
import { usePageData } from './hooks';
import { Ago, Button, ErrorNotice, Loading, Notice, TextButton } from './parts';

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
  const { state, refresh } = usePageData(page, account);
  if (state.status === 'loading')
    return <Loading label="Loading from GitHub" />;
  if (state.status === 'error') {
    return (
      <div className="space-y-3.5">
        <ErrorNotice error={state.error} />
        {state.error.code !== 'not_found' && (
          <Button onClick={refresh}>Try again</Button>
        )}
      </div>
    );
  }
  const { data, fetchedAt, stale } = state.page;
  return (
    <>
      {stale && (
        <div className="mb-5">
          <Notice title="Showing a saved copy">
            {explainError(stale).title}. {explainError(stale).advice}
          </Notice>
        </div>
      )}
      {children(data)}
      <p className="mt-7 flex items-baseline justify-between gap-4 text-sm text-muted">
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
