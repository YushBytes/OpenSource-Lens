import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { LensError } from '@/lib/errors';
import type { LoadedPage } from '@/lib/github/load';
import { send, type Replies } from '@/lib/messages';
import { parseGitHubUrl, type GitHubPage } from '@/lib/page';

export type AccountState = Replies['account.get'];

/** The current account and rate limit, kept in step with every other open page. */
export function useAccount() {
  const [state, setState] = useState<AccountState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<LensError | null>(null);

  useEffect(() => {
    let current = true;
    const refresh = () => {
      send({ type: 'account.get' }).then(
        (next) => {
          if (current) setState(next);
        },
        (reason: unknown) => {
          if (current) setError(LensError.from(reason));
        },
      );
    };
    const onChange = (changes: Record<string, unknown>) => {
      if ('session' in changes || 'ended' in changes || 'rateLimit' in changes)
        refresh();
    };
    // Listen before asking, or a change in between would be missed.
    browser.storage.session.onChanged.addListener(onChange);
    refresh();
    return () => {
      current = false;
      browser.storage.session.onChanged.removeListener(onChange);
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      await send({ type: 'account.connect' });
    } catch (reason) {
      setError(LensError.from(reason));
    } finally {
      setConnecting(false);
    }
  }, []);

  return { state, connecting, error, connect };
}
export type AccountControls = ReturnType<typeof useAccount>;

/** `undefined` until the browser has answered. */
export type ActivePage = ReturnType<typeof parseGitHubUrl> | undefined;

/** Follows the active tab, including GitHub's in-page navigation, without injecting any code. */
export function useActivePage(): ActivePage {
  const [address, setAddress] = useState<string | null>();

  useEffect(() => {
    let current = true;
    const refresh = () => {
      void browser.tabs
        .query({ active: true, currentWindow: true })
        .then(([tab]) => {
          if (current) setAddress(tab?.url ?? null);
        });
    };
    // Listen before asking, or a tab change in between would be missed.
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(refresh);
    refresh();
    return () => {
      current = false;
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(refresh);
    };
  }, []);

  return address === undefined ? undefined : parseGitHubUrl(address ?? '');
}

export type PageState =
  | { status: 'loading' }
  | { status: 'ready'; page: LoadedPage; refreshing: boolean }
  | { status: 'error'; error: LensError };

interface Settled {
  key: string;
  attempt: number;
  result: LoadedPage | LensError;
}

/** Loads a page's data and cancels the request when the page or account changes. */
export function usePageData(page: GitHubPage, account: string) {
  const target = JSON.stringify(page);
  const key = `${account} ${target}`;
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const settle = (result: LoadedPage | LensError) => {
      if (!controller.signal.aborted) setSettled({ key, attempt, result });
    };
    send(
      {
        type: 'page.load',
        page: JSON.parse(target) as GitHubPage,
        force: attempt > 0,
      },
      controller.signal,
    ).then(settle, (reason: unknown) => {
      const error = LensError.from(reason);
      // The account changed while loading, so ask again as the new account.
      if (error.code === 'cancelled') {
        if (!controller.signal.aborted) setAttempt((n) => n + 1);
      } else settle(error);
    });
    return () => {
      controller.abort();
    };
  }, [key, target, attempt]);

  const refresh = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);

  let state: PageState = { status: 'loading' };
  if (settled?.key === key) {
    const refreshing = settled.attempt !== attempt;
    if (!(settled.result instanceof LensError)) {
      state = { status: 'ready', page: settled.result, refreshing };
    } else if (!refreshing) {
      state = { status: 'error', error: settled.result };
    }
  }
  return { state, refresh };
}

/** The current time, updated often enough for "2 minutes ago" to stay true. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}
