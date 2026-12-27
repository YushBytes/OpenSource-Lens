import type { ReactNode } from 'react';
import { browser } from 'wxt/browser';
import { formatClock, formatCount } from './format';
import type { AccountControls } from './hooks';
import { ErrorNotice, TextButton } from './parts';

export const openSettings = () => {
  void browser.runtime.openOptionsPage();
};

/** Who is connected and how much of GitHub's hourly allowance is left. */
export function ConnectionStatus({
  controls,
  children,
}: {
  controls: AccountControls;
  children?: ReactNode;
}) {
  const { state, connecting, error, connect } = controls;
  if (!state) return null;
  const { account, rateLimit } = state;
  const low = rateLimit && rateLimit.remaining < rateLimit.limit / 10;
  const isGuest = account.status === 'guest';
  return (
    <div className="space-y-2.5 text-sm">
      {error && <ErrorNotice error={error} />}
      <div className="flex items-baseline justify-between gap-4">
        <p className="min-w-0 wrap-break-word">
          {isGuest ? (
            account.expiredLogin ? (
              `${account.expiredLogin}'s session ended`
            ) : (
              'Guest'
            )
          ) : (
            <>
              <span className="text-muted">Connected as </span>
              {account.login}
            </>
          )}
        </p>
        {isGuest && (
          <TextButton
            disabled={connecting}
            onClick={() => {
              void connect();
            }}
          >
            {connecting
              ? 'Waiting for GitHub'
              : account.expiredLogin
                ? 'Reconnect'
                : 'Connect GitHub'}
          </TextButton>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <p className={`tabular-nums ${low ? 'font-medium' : 'text-muted'}`}>
          {rateLimit
            ? `${formatCount(rateLimit.remaining)} of ${formatCount(rateLimit.limit)} requests left until ${formatClock(rateLimit.resetAt)}`
            : 'No requests sent yet'}
        </p>
        {children}
      </div>
    </div>
  );
}
