import { browser } from 'wxt/browser';
import { ConnectionStatus, openSettings } from '@/ui/Connection';
import { useAccount, useActivePage } from '@/ui/hooks';
import { PageHeading, summarizePage } from '@/ui/PageDetails';
import { PageLoader } from '@/ui/PageLoader';
import { Button, Facts, Mark, TextButton, TextLink } from '@/ui/parts';

async function openSidePanel() {
  const { id } = await browser.windows.getCurrent();
  if (id === undefined) return;
  await browser.sidePanel.open({ windowId: id });
  window.close();
}

export function App() {
  const page = useActivePage();
  const controls = useAccount();
  const account = controls.state?.account;

  return (
    <div className="w-90 px-5 pt-4 pb-5">
      <header className="mb-5 flex items-center gap-2 text-sm">
        <Mark className="size-5" />
        <span className="font-semibold">OpenSource Lens</span>
        <span className="ml-auto">
          <TextButton onClick={openSettings}>Settings</TextButton>
        </span>
      </header>

      <main className="min-h-40">
        {page && page !== 'unsupported' && account ? (
          <PageLoader page={page} account={JSON.stringify(account)}>
            {(data) => (
              <>
                <PageHeading data={data} />
                <div className="mt-5">
                  <Facts>
                    {summarizePage(data).facts}
                    {summarizePage(data).guide}
                  </Facts>
                </div>
                <Button
                  primary
                  className="mt-4 w-full"
                  onClick={() => {
                    void openSidePanel();
                  }}
                >
                  Open full details
                </Button>
              </>
            )}
          </PageLoader>
        ) : (
          page !== undefined && <NoPage onGitHub={page === 'unsupported'} />
        )}
      </main>

      <footer className="mt-5 border-t border-line pt-3.5">
        <ConnectionStatus controls={controls} />
      </footer>
    </div>
  );
}

function NoPage({ onGitHub }: { onGitHub: boolean }) {
  return (
    <>
      <h1 className="text-xl leading-snug font-semibold tracking-tight text-balance">
        {onGitHub
          ? 'Nothing to describe on this GitHub page'
          : 'Open a page on GitHub'}
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-pretty text-muted">
        OpenSource Lens describes public repositories, issues, pull requests and
        profiles.
      </p>
      <p className="mt-4 text-sm">
        <TextLink href="https://github.com/explore">Explore GitHub</TextLink>
      </p>
    </>
  );
}
