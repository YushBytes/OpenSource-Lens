import { browser } from 'wxt/browser';
import { HAS_SERVICE } from '@/lib/config';
import { formatClock, formatCount } from './format';
import type { AccountControls } from './hooks';
import { Button, ErrorNotice } from './parts';

export const openSettings = () => {
  void browser.runtime.openOptionsPage();
};

/** Who is connected and how much of GitHub's hourly allowance is left. */
export function ConnectionStatus({ controls }: { controls: AccountControls }) {
  const { state, connecting, error, connect } = controls;
  if (!state) return null;
  const { account, rateLimit } = state;
  const low = rateLimit && rateLimit.remaining < rateLimit.limit / 10;
  const isGuest = account.status === 'guest';
  return (
    <div className="space-y-2.5 text-[13px]">
      {error && <ErrorNotice error={error} />}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-medium wrap-anywhere">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${isGuest ? 'border-[1.5px] border-muted' : 'bg-mint'}`}
            />
            {isGuest ? (
              account.expiredLogin ? (
                `${account.expiredLogin}'s session ended`
              ) : (
                'Guest'
              )
            ) : (
              <>
                <span className="sr-only">Connected as </span>
                {account.login}
              </>
            )}
          </p>
          <p
            className={`text-xs tabular-nums ${low ? 'font-medium' : 'text-muted'}`}
          >
            {rateLimit
              ? `${formatCount(rateLimit.remaining)} of ${formatCount(rateLimit.limit)} requests left until ${formatClock(rateLimit.resetAt)}`
              : 'No requests sent yet'}
          </p>
        </div>
        {isGuest && HAS_SERVICE && (
          <Button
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
          </Button>
        )}
      </div>
    </div>
  );
}
