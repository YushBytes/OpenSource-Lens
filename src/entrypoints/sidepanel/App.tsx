import { ConnectionStatus, openSettings } from '@/ui/Connection';
import { useAccount, useActivePage } from '@/ui/hooks';
import { PageDetails } from '@/ui/PageDetails';
import { PageLoader } from '@/ui/PageLoader';
import { Mark, TextButton } from '@/ui/parts';

export function App() {
  const page = useActivePage();
  const controls = useAccount();
  const account = controls.state?.account;

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex-1 px-5 pt-5 pb-7">
        {page && page !== 'unsupported' && account ? (
          <PageLoader page={page} account={JSON.stringify(account)}>
            {(data) => <PageDetails data={data} />}
          </PageLoader>
        ) : (
          page !== undefined && <NoPage onGitHub={page === 'unsupported'} />
        )}
      </main>
      <footer className="sticky bottom-0 border-t border-line bg-surface px-5 py-3">
        <ConnectionStatus controls={controls}>
          <TextButton onClick={openSettings}>Settings</TextButton>
        </ConnectionStatus>
      </footer>
    </div>
  );
}

function NoPage({ onGitHub }: { onGitHub: boolean }) {
  return (
    <div className="pt-[12dvh]">
      <Mark className="size-10" />
      <h1 className="mt-5 text-xl leading-snug font-semibold tracking-tight text-balance">
        {onGitHub
          ? 'Nothing to describe on this GitHub page'
          : 'Open a page on GitHub'}
      </h1>
      <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-pretty text-muted">
        Go to a public repository, issue, pull request or profile. This panel
        follows you as you browse GitHub.
      </p>
    </div>
  );
}
