import { browser } from 'wxt/browser';
import { Companion } from '@/ui/Companion';
import { PageHeading, summarizePage } from '@/ui/PageDetails';
import { PageLoader } from '@/ui/PageLoader';
import { Button, Facts, Panel } from '@/ui/parts';
import { SaveButton } from '@/ui/Repositories';

async function openSidePanel() {
  const { id } = await browser.windows.getCurrent();
  if (id === undefined) return;
  await browser.sidePanel.open({ windowId: id });
  window.close();
}

export function App() {
  return (
    <Companion
      count={3}
      className="w-95"
      renderPage={(page, account) => (
        <PageLoader page={page} account={account}>
          {(data) => (
            <Panel>
              <PageHeading data={data} />
              <div className="px-4 pb-4">
                <Facts>
                  {summarizePage(data).facts}
                  {summarizePage(data).guide}
                </Facts>
                <div className="mt-3 flex gap-2">
                  <Button
                    look="primary"
                    className="flex-1"
                    onClick={() => {
                      void openSidePanel();
                    }}
                  >
                    Open full details
                  </Button>
                  {data.kind === 'repository' && (
                    <SaveButton repository={data.repository} labelled />
                  )}
                </div>
              </div>
            </Panel>
          )}
        </PageLoader>
      )}
    />
  );
}
