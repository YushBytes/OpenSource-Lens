import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { browser } from 'wxt/browser';
import { LensError } from '@/lib/errors';
import { send, type Message, type Replies } from '@/lib/messages';
import { parseGitHubUrl } from '@/lib/page';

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
      const relevant = ['session', 'ended', 'rateLimit', 'searchLimit'];
      if (relevant.some((key) => key in changes)) refresh();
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

type Request = Extract<
  Message,
  {
    type:
      | 'page.load'
      | 'repository.research'
      | 'discover.search'
      | 'discover.recommend'
      | 'issues.search'
      | 'issue.load'
      | 'activity.load'
      | 'plan.load'
      | 'review.load';
  }
>;
type Value<T extends Request> = Replies[T['type']];

export type RequestState<T> =
  /** `previous` is the last answer, for lists that should not flash while filters change. */
  | { status: 'loading'; previous: T | null }
  | { status: 'ready'; value: T; refreshing: boolean }
  | { status: 'error'; error: LensError };

/**
 * Asks the service worker for data, and cancels when the question changes. `scope` holds whatever
 * else the answer depends on, such as the account.
 */
export function useRequest<T extends Request>(
  request: Omit<T, 'force'>,
  scope: string,
) {
  const target = JSON.stringify(request);
  const key = `${scope} ${target}`;
  // Counted per question, so refreshing one page does not make the next one skip the cache.
  const [asked, setAsked] = useState({ key, attempt: 0 });
  const attempt = asked.key === key ? asked.attempt : 0;
  const [settled, setSettled] = useState<{
    key: string;
    attempt: number;
    result: Value<T> | LensError;
  } | null>(null);

  const refresh = useCallback(() => {
    setAsked((last) => ({
      key,
      attempt: last.key === key ? last.attempt + 1 : 1,
    }));
  }, [key]);

  useEffect(() => {
    const controller = new AbortController();
    const settle = (result: Value<T> | LensError) => {
      if (!controller.signal.aborted) setSettled({ key, attempt, result });
    };
    const message = {
      ...(JSON.parse(target) as Omit<T, 'force'>),
      force: attempt > 0,
    } as T;
    send(message, controller.signal).then(settle, (reason: unknown) => {
      const error = LensError.from(reason);
      // The account changed while loading, so ask again as the new account.
      if (error.code === 'cancelled') {
        if (!controller.signal.aborted) refresh();
      } else settle(error);
    });
    return () => {
      controller.abort();
    };
  }, [key, target, attempt, refresh]);

  useEffect(() => {
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);

  const answer = settled?.result;
  let state: RequestState<Value<T>> = {
    status: 'loading',
    previous:
      answer === undefined || answer instanceof LensError ? null : answer,
  };
  if (settled?.key === key) {
    const refreshing = settled.attempt !== attempt;
    if (!(settled.result instanceof LensError)) {
      state = { status: 'ready', value: settled.result, refreshing };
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

/** The part of the address after `#`, which selects the workspace page and its filters. */
export function useHash() {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('hashchange', onChange);
      return () => {
        window.removeEventListener('hashchange', onChange);
      };
    },
    () => window.location.hash.slice(1),
  );
}

/** Replaces instead of adding to the history when a filter only refines the same search. */
export function navigate(path: string, { replace = false } = {}) {
  if (replace) {
    window.history.replaceState(null, '', `#${path}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = path;
  }
}
