import { useEffect, useState, type ReactNode } from 'react';
import { browser } from 'wxt/browser';
import { listAccess } from '@/lib/access';
import { GITHUB_AUTHORIZATIONS_URL, REPOSITORY_URL } from '@/lib/config';
import { send } from '@/lib/messages';
import { preferences, THEMES, type Theme } from '@/lib/preferences';
import { formatClock } from '@/ui/format';
import { useAccount, type AccountControls } from '@/ui/hooks';
import { Button, ErrorNotice, Mark, Notice, TextLink } from '@/ui/parts';

export function App() {
  const controls = useAccount();
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
      <header className="flex items-center gap-3">
        <Mark className="size-7" />
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      </header>
      <main className="mt-9">
        <Group title="GitHub account">
          <AccountSettings controls={controls} />
        </Group>
        <Group title="Theme">
          <ThemeSettings />
        </Group>
        <Group title="Local data">
          <DataSettings />
        </Group>
        <Group title="Browser access">
          <AccessSettings />
        </Group>
      </main>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-3 border-t border-line py-7 sm:grid-cols-[11rem_1fr]">
      <h2 className="font-semibold">{title}</h2>
      <div className="min-w-0 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

const revocation = (revoked: boolean) =>
  revoked ? (
    <Notice title="Disconnected">
      GitHub access was revoked and account data was removed from this browser.
    </Notice>
  ) : (
    <Notice title="Disconnected from this browser">
      GitHub did not confirm that access was revoked. It ends by itself within 8
      hours, or you can{' '}
      <TextLink href={GITHUB_AUTHORIZATIONS_URL}>revoke it on GitHub</TextLink>.
    </Notice>
  );

function AccountSettings({ controls }: { controls: AccountControls }) {
  const { state, connecting, error, connect } = controls;
  const [revoked, setRevoked] = useState<boolean | null>(null);
  if (!state) return null;
  const { account } = state;

  if (account.status === 'connected') {
    return (
      <>
        <p>
          Connected as <strong>{account.login}</strong> until{' '}
          {formatClock(account.expiresAt)}, or until you close the browser.
        </p>
        <p className="mt-1 text-muted">
          Disconnecting ends this session. To remove OpenSource Lens from your
          account completely, use{' '}
          <TextLink href={GITHUB_AUTHORIZATIONS_URL}>GitHub settings</TextLink>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button
            onClick={() => {
              void send({ type: 'account.disconnect' }).then((reply) => {
                setRevoked(reply.revoked);
              });
            }}
          >
            Disconnect
          </Button>
          <Button
            disabled={connecting}
            onClick={() => {
              void connect();
            }}
          >
            {connecting ? 'Waiting for GitHub' : 'Switch account'}
          </Button>
        </div>
        {error && (
          <div className="mt-4">
            <ErrorNotice error={error} />
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <p>
        {account.expiredLogin
          ? `The session for ${account.expiredLogin} has ended. You are browsing as a guest.`
          : 'You are browsing as a guest.'}
      </p>
      <p className="mt-1 text-muted">
        Connecting raises GitHub's limit from 60 to 5,000 requests per hour. It
        gives read access to public data only.
      </p>
      <Button
        primary
        className="mt-4"
        disabled={connecting}
        onClick={() => {
          setRevoked(null);
          void connect();
        }}
      >
        {connecting
          ? 'Waiting for GitHub'
          : account.expiredLogin
            ? 'Reconnect GitHub'
            : 'Connect GitHub'}
      </Button>
      {(error ?? revoked !== null) && (
        <div className="mt-4">
          {error ? <ErrorNotice error={error} /> : revocation(revoked === true)}
        </div>
      )}
    </>
  );
}

const THEME_NAMES: Record<Theme, string> = {
  system: 'Match system',
  light: 'Light',
  dark: 'Dark',
};

function ThemeSettings() {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const stop = preferences.watch((saved) => {
      setTheme(saved.theme);
    });
    void preferences.getValue().then((saved) => {
      setTheme(saved.theme);
    });
    return stop;
  }, []);

  return (
    <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
      <legend className="sr-only">Theme</legend>
      {THEMES.map((option) => (
        <label
          key={option}
          className="flex min-h-6 cursor-pointer items-center gap-2"
        >
          <input
            type="radio"
            name="theme"
            className="size-4 accent-accent"
            checked={theme === option}
            onChange={() => {
              // Show the choice at once; saving it takes a moment.
              setTheme(option);
              void preferences.setValue({ theme: option });
            }}
          />
          {THEME_NAMES[option]}
        </label>
      ))}
    </fieldset>
  );
}

function DataSettings() {
  const [count, setCount] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<ReactNode>(null);

  useEffect(() => {
    const refresh = () => {
      void send({ type: 'data.usage' }).then((usage) => {
        setCount(usage.cachedResponses);
      });
    };
    browser.storage.session.onChanged.addListener(refresh);
    refresh();
    return () => {
      browser.storage.session.onChanged.removeListener(refresh);
    };
  }, []);

  return (
    <>
      <p>
        {count === null
          ? 'Counting saved GitHub responses.'
          : count === 1
            ? '1 GitHub response is saved.'
            : `${String(count)} GitHub responses are saved.`}
      </p>
      <p className="mt-1 text-muted">
        Saved responses and your session stay in memory and disappear when the
        browser closes. Only your theme is kept on disk. OpenSource Lens
        collects no analytics and no browsing history.
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {confirming ? (
          <>
            <Button
              primary
              autoFocus
              onClick={() => {
                setConfirming(false);
                void send({ type: 'data.deleteAll' }).then(({ revoked }) => {
                  setDone(
                    revoked ? (
                      <Notice title="All local data was deleted">
                        You are browsing as a guest.
                      </Notice>
                    ) : (
                      revocation(false)
                    ),
                  );
                });
              }}
            >
              Disconnect and delete all data
            </Button>
            <Button
              onClick={() => {
                setConfirming(false);
              }}
            >
              Keep my data
            </Button>
          </>
        ) : (
          <>
            <Button
              disabled={!count}
              onClick={() => {
                void send({ type: 'data.clearCache' }).then(() => {
                  setDone(<Notice title="Saved responses were cleared" />);
                });
              }}
            >
              Clear saved responses
            </Button>
            <Button
              onClick={() => {
                setDone(null);
                setConfirming(true);
              }}
            >
              Delete all local data
            </Button>
          </>
        )}
      </div>
      {done && <div className="mt-4">{done}</div>}
    </>
  );
}

const ACCESS_REASONS: Record<string, string> = {
  identity: 'Opens the GitHub sign-in window when you choose to connect.',
  storage: 'Keeps your theme, session and saved responses.',
  sidePanel: 'Shows details beside the page.',
  'https://github.com/*':
    'Reads the address of GitHub tabs to know which page you are on. Nothing is added to the page.',
};

function AccessSettings() {
  const manifest = browser.runtime.getManifest();
  const access = manifest.manifest_version === 3 ? listAccess(manifest) : [];
  return (
    <>
      <dl className="space-y-3">
        {access.map((name) => (
          <div key={name}>
            <dt className="font-mono text-xs break-all">{name}</dt>
            <dd className="text-muted">{ACCESS_REASONS[name]}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-muted">
        Version {manifest.version}.{' '}
        <TextLink
          href={`${REPOSITORY_URL}/blob/main/docs/SECURITY_AND_PRIVACY.md`}
        >
          Read how your data is handled
        </TextLink>
      </p>
    </>
  );
}
