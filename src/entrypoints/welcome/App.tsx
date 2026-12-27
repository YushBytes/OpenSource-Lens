import { REPOSITORY_URL } from '@/lib/config';
import { useAccount } from '@/ui/hooks';
import { Button, ErrorNotice, Mark, TextLink } from '@/ui/parts';

export function App() {
  const { state, connecting, error, connect } = useAccount();
  const account = state?.account;
  const connected = account?.status === 'connected';

  return (
    <div className="relative grid min-h-dvh items-center overflow-hidden lg:grid-cols-[minmax(0,1fr)_38vw]">
      <main className="mx-auto w-full max-w-xl px-6 py-14 lg:mr-0 lg:pl-12">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Mark className="size-6" />
          OpenSource Lens
        </p>
        <h1 className="mt-10 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
          Read a project before you join it
        </h1>
        <p className="mt-5 text-base leading-relaxed text-pretty text-muted">
          Open a repository, issue, pull request or profile on GitHub.
          OpenSource Lens shows how active it is, what it expects from
          contributors and where things stand.
        </p>

        {connected ? (
          <div className="mt-9" role="status">
            <p className="font-medium">Connected as {account.login}</p>
            <p className="mt-1 text-sm text-muted">
              Open any GitHub page, then select OpenSource Lens in the toolbar.
            </p>
          </div>
        ) : (
          <table className="mt-9 w-full text-left text-sm">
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
            <tbody className="[&_td]:border-t [&_td]:border-line [&_td]:py-2 [&_th]:border-t [&_th]:border-line [&_th]:py-2">
              <tr>
                <th scope="row" className="pr-4 font-normal text-muted">
                  Requests per hour
                </th>
                <td className="tabular-nums">5,000</td>
                <td className="tabular-nums">60</td>
              </tr>
              <tr>
                <th scope="row" className="pr-4 font-normal text-muted">
                  Can read
                </th>
                <td>Public data</td>
                <td>Public data</td>
              </tr>
              <tr>
                <th scope="row" className="pr-4 font-normal text-muted">
                  Can change
                </th>
                <td>Nothing</td>
                <td>Nothing</td>
              </tr>
            </tbody>
          </table>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          {!connected && (
            <Button
              primary
              disabled={connecting}
              className="min-h-11 px-5 text-base"
              onClick={() => {
                void connect();
              }}
            >
              {connecting ? 'Waiting for GitHub' : 'Connect GitHub'}
            </Button>
          )}
          <TextLink href={REPOSITORY_URL}>
            {connected ? 'Try it on our repository' : 'Continue as a guest'}
          </TextLink>
        </div>
        {error && (
          <div className="mt-5">
            <ErrorNotice error={error} />
          </div>
        )}
      </main>
      <Mark fine className="hidden h-[115vh] max-w-none text-muted lg:block" />
    </div>
  );
}
