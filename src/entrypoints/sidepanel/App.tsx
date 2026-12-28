import { Companion } from '@/ui/Companion';
import { PageDetails } from '@/ui/PageDetails';
import { PageLoader } from '@/ui/PageLoader';

export function App() {
  return (
    <Companion
      count={10}
      className="min-h-dvh"
      renderPage={(page, account) => (
        <PageLoader page={page} account={account}>
          {(data) => <PageDetails data={data} />}
        </PageLoader>
      )}
    />
  );
}
