import { HAS_SERVICE } from '@/lib/config';
import { useAccount } from '@/ui/hooks';
import {
  Button,
  ErrorNotice,
  LensField,
  LinkButton,
  Mark,
  Panel,
} from '@/ui/parts';
import { workspaceUrl } from '@/ui/workspace/address';

const COMPARISON = [
  ['Requests per hour', '5,000', '60'],
  ['Searches per minute', '30', '10'],
  ['Can read', 'Public data', 'Public data'],
  ['Can change', 'Nothing', 'Nothing'],
];

export function App() {
  const { state, connecting, error, connect } = useAccount();
  const account = state?.account;
  const connected = account?.status === 'connected';

  return (
    <div className="dots grid min-h-dvh items-center gap-10 px-5 py-10 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:px-16">
      <main>
        <Panel className="p-6 sm:p-8">
          <p className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
            <Mark className="size-8" />
            OpenSource Lens
          </p>
          <h1 className="mt-8 text-[2rem] leading-[1.12] font-semibold tracking-tight text-balance">
            Find a project worth joining, and read it before you do
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-pretty text-muted">
            Discover repositories that fit your languages and interests. On
            GitHub, see how active a project is and what it expects from
            contributors.
          </p>

          {!HAS_SERVICE ? (
            <p className="mt-7 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
              No account needed. It reads public data from GitHub and changes
              nothing there. What you save stays in this browser.
            </p>
          ) : connected ? (
            <div className="mt-7 rounded-control bg-sunken px-4 py-3 shadow-field">
              <p role="status" className="text-sm font-semibold">
                Connected as {account.login}
              </p>
              <p className="text-[13px] text-muted">
                Next, choose what you like to work on.
              </p>
            </div>
          ) : (
            <table className="mt-7 w-full text-left text-[13px]">
              <caption className="sr-only">
                Connecting GitHub compared with browsing as a guest
              </caption>
              <thead>
                <tr>
                  <td />
                  <th scope="col" className="pb-2 font-semibold">
                    Connected
                  </th>
                  <th scope="col" className="pb-2 font-semibold">
                    Guest
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map(([name, ...values]) => (
                  <tr key={name} className="border-t border-line">
                    <th
                      scope="row"
                      className="py-2 pr-4 font-normal text-muted"
                    >
                      {name}
                    </th>
                    {values.map((value, index) => (
                      <td key={index} className="font-medium tabular-nums">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="mt-7 flex flex-wrap gap-2.5">
            {connected || !HAS_SERVICE ? (
              <LinkButton look="primary" size="md" href={workspaceUrl('/')}>
                Choose your interests
              </LinkButton>
            ) : (
              <>
                <Button
                  look="primary"
                  size="md"
                  disabled={connecting}
                  onClick={() => {
                    void connect();
                  }}
                >
                  {connecting ? 'Waiting for GitHub' : 'Connect GitHub'}
                </Button>
                <LinkButton size="md" href={workspaceUrl('/')}>
                  Continue as a guest
                </LinkButton>
              </>
            )}
          </div>
          {error && (
            <div className="mt-4">
              <ErrorNotice error={error} />
            </div>
          )}
        </Panel>
      </main>
      <LensField className="mx-auto hidden w-full max-w-md lg:block" />
    </div>
  );
}
