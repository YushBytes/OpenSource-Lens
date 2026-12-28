import { useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { LensError } from '@/lib/errors';
import { addressOf, keyOf } from '@/lib/github/changes';
import { send, type Replies } from '@/lib/messages';
import {
  EVENT_DAYS,
  INTERVALS,
  isActive,
  MAX_WATCHED,
  WATCH_DAYS,
  type Interval,
  type WatchEvent,
  type WatchItem,
  type WatchSettings,
} from '@/lib/watch';
import { ChipOption, Label } from '../fields';
import { formatCount } from '../format';
import { useNow } from '../hooks';
import { useLibrary } from '../library';
import {
  Ago,
  Button,
  Day,
  EmptyState,
  ErrorNotice,
  LinkButton,
  Loading,
  Notice,
  Panel,
  RowList,
  Section,
  Select,
  TextButton,
  TextLink,
} from '../parts';
import { issuePath, researchPath, reviewPath } from './address';

type Watching = Replies['watch.get'];

/** What changed in the things that someone chose to watch. */
export function InboxPage({ connected }: { connected: boolean }) {
  const { watching } = useLibrary();
  if (!watching) {
    return (
      <Panel>
        <Loading label="Reading your inbox" rows={5} />
      </Panel>
    );
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <Events watching={watching} />
      <div className="min-w-0 space-y-4">
        <Watched items={watching.items} />
        <Settings
          key={connected ? 'account' : 'guest'}
          watching={watching}
          connected={connected}
        />
      </div>
    </div>
  );
}

function Events({ watching }: { watching: Watching }) {
  const { run } = useLibrary();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<LensError | null>(null);
  const running = useRef<AbortController | null>(null);
  const { events, items } = watching;
  const now = useNow();
  const active = items.filter((i) => isActive(i, now)).length;
  const unread = events.filter((e) => !e.read).length;
  const shown = onlyUnread ? events.filter((e) => !e.read) : events;

  const check = async () => {
    const controller = new AbortController();
    running.current = controller;
    setChecking(true);
    setError(null);
    try {
      await send({ type: 'watch.check' }, controller.signal);
    } catch (reason) {
      const problem = LensError.from(reason);
      if (problem.code !== 'cancelled') setError(problem);
    }
    setChecking(false);
  };

  return (
    <Panel className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line p-4">
        <h2 className="text-base font-semibold">Changes</h2>
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="sr-only">Show</legend>
          {[false, true].map((value) => (
            <ChipOption
              key={String(value)}
              type="radio"
              name="unread"
              checked={onlyUnread === value}
              onChange={() => {
                setOnlyUnread(value);
              }}
            >
              {value ? `Unread (${formatCount(unread)})` : 'All'}
            </ChipOption>
          ))}
        </fieldset>
        <div className="ml-auto flex flex-wrap gap-2">
          {checking ? (
            <Button onClick={() => running.current?.abort()}>Cancel</Button>
          ) : (
            <Button
              look="primary"
              disabled={active === 0}
              onClick={() => void check()}
            >
              Check now
            </Button>
          )}
        </div>
      </div>
      <div role="status" className="text-[13px] text-muted">
        {checking && <p className="px-4 pt-3">Asking GitHub about {active}.</p>}
      </div>
      {error && (
        <div className="p-4">
          <ErrorNotice error={error} />
          <p className="mt-2 text-xs text-muted">
            What was checked before this is saved. The rest comes first next
            time.
          </p>
        </div>
      )}
      {shown.length === 0 ? (
        items.length === 0 ? (
          <EmptyState
            title="Nothing is watched yet"
            action={<LinkButton href="#/saved">See what you saved</LinkButton>}
          >
            Open a repository, issue or pull request and select Watch. You then
            see new releases, issues for newcomers, comments and status changes
            here.
          </EmptyState>
        ) : (
          <EmptyState title={onlyUnread ? 'Nothing unread' : 'No changes yet'}>
            {watching.settings.every === 'manual'
              ? 'Changes since you began to watch appear when you check.'
              : 'Changes since you began to watch appear after the next check.'}
          </EmptyState>
        )
      ) : (
        <>
          <RowList>
            {shown.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </RowList>
          <div className="flex flex-wrap items-center gap-2 border-t border-line p-4">
            <Button
              disabled={unread === 0}
              onClick={() =>
                void run({ type: 'watch.mark', ids: null, read: true })
              }
            >
              Mark all as read
            </Button>
            <Button
              look="quiet"
              disabled={unread === events.length}
              onClick={() => void run({ type: 'watch.clearRead' })}
            >
              Remove read ones
            </Button>
            <p className="ml-auto text-xs text-muted">
              Kept for {EVENT_DAYS} days.
            </p>
          </div>
        </>
      )}
    </Panel>
  );
}

function EventRow({ event }: { event: WatchEvent }) {
  const { run } = useLibrary();
  const mark = (read: boolean) =>
    void run({ type: 'watch.mark', ids: [event.id], read });
  return (
    <li className="flex gap-3 p-4">
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2 shrink-0 rounded-full ${event.read ? '' : 'bg-azure'}`}
      />
      <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
        <p className={`text-sm ${event.read ? '' : 'font-semibold'}`}>
          {!event.read && <span className="sr-only">Unread: </span>}
          <a
            href={event.url}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              if (!event.read) mark(true);
            }}
            className="rounded-sm wrap-anywhere hover:underline"
          >
            {event.text}
          </a>
        </p>
        <p className="wrap-anywhere text-muted">
          {event.name}
          {event.title !== event.name && `, ${event.title}`}
        </p>
        <p className="text-xs text-muted">
          {event.at && (
            <>
              Happened <Ago time={event.at} />,{' '}
            </>
          )}
          {event.at ? 'found' : 'Found'} <Ago time={event.foundAt} />.{' '}
          <TextButton
            onClick={() => {
              mark(!event.read);
            }}
          >
            {event.read ? 'Mark as unread' : 'Mark as read'}
          </TextButton>
        </p>
      </div>
    </li>
  );
}

const pathOf = ({ kind, name, number }: WatchItem) =>
  kind === 'repository' || number === null
    ? researchPath(name)
    : kind === 'pull'
      ? reviewPath(name, number)
      : issuePath(name, number);

function Watched({ items }: { items: WatchItem[] }) {
  const { run } = useLibrary();
  const now = useNow();
  if (items.length === 0) return null;
  return (
    <Section
      title="Watched"
      aside={
        <span className="text-xs text-muted tabular-nums">
          {items.length} of {MAX_WATCHED}
        </span>
      }
    >
      <ul
        className="max-h-112 divide-y divide-line overflow-y-auto"
        tabIndex={0}
      >
        {items.map((item) => {
          const key = keyOf(item);
          const ended = item.until <= now;
          const change = (change: { muted: boolean } | { renew: true }) =>
            void run({ type: 'watch.change', key, change });
          const name = `${item.name}${item.number ? ` #${String(item.number)}` : ''}`;
          return (
            <li key={key} className="py-2.5 text-[13px] leading-relaxed">
              <a
                href={`#${pathOf(item)}`}
                className="rounded-sm font-medium wrap-anywhere hover:underline"
              >
                {name}
              </a>
              {item.number !== null && (
                <p className="truncate text-xs text-muted">{item.title}</p>
              )}
              <p className="text-xs text-muted">
                {item.problem ? (
                  <TextLink href={addressOf(item)}>Not available</TextLink>
                ) : ended ? (
                  'Ended'
                ) : item.muted ? (
                  'Muted'
                ) : item.checkedAt ? (
                  <>
                    Checked <Ago time={item.checkedAt} />
                  </>
                ) : (
                  'Not checked yet'
                )}
                {!ended && !item.muted && (
                  <>
                    , until <Day time={new Date(item.until).toISOString()} />
                  </>
                )}
              </p>
              <p className="flex gap-x-3 text-xs">
                {ended ? (
                  <TextButton
                    aria-label={`Watch ${name} for ${String(WATCH_DAYS)} more days`}
                    onClick={() => {
                      change({ renew: true });
                    }}
                  >
                    {WATCH_DAYS} more days
                  </TextButton>
                ) : (
                  <TextButton
                    aria-label={`${item.muted ? 'Unmute' : 'Mute'} ${name}`}
                    onClick={() => {
                      change({ muted: !item.muted });
                    }}
                  >
                    {item.muted ? 'Unmute' : 'Mute'}
                  </TextButton>
                )}
                <TextButton
                  aria-label={`Stop watching ${name}`}
                  onClick={() => void run({ type: 'watch.remove', key })}
                >
                  Stop
                </TextButton>
              </p>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clock = (hour: number) =>
  new Date(2026, 0, 1, hour).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

function Settings({
  watching,
  connected,
}: {
  watching: Watching;
  connected: boolean;
}) {
  const { run } = useLibrary();
  const { settings, nextCheck, failures, pausedUntil, canNotify } = watching;
  const notifying = settings.notify && canNotify;
  const [denied, setDenied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const change = (part: Partial<WatchSettings>) =>
    run({ type: 'watch.settings', settings: { ...settings, ...part } });
  const allow = async () => {
    // Asked for here, because the browser accepts the question only right after a click.
    const granted = await browser.permissions
      .request({ permissions: ['notifications'] })
      .catch(() => false);
    setDenied(!granted);
    if (granted) await change({ notify: true });
  };
  const automatic = settings.every !== 'manual';
  // The timer keeps its rhythm, and a check that comes too early after a failure is skipped.
  let next = nextCheck ?? 0;
  while (next < pausedUntil)
    next += (INTERVALS[settings.every].minutes ?? 60) * 60_000;
  return (
    <Section title="When to check">
      <div className="space-y-4 text-[13px] leading-relaxed">
        <label className="block">
          <Label>Look for changes</Label>
          <Select
            className="w-full"
            value={settings.every}
            onChange={(event) => {
              const every = event.target.value as Interval;
              void change({
                every,
                ...(every === 'manual' && { notify: false }),
              });
            }}
          >
            {Object.entries(INTERVALS).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </Select>
        </label>
        <p className="text-xs text-muted">
          {automatic
            ? 'Only while the browser is open, so a change can be hours old when you hear of it.'
            : 'Nothing runs in the background.'}{' '}
          {automatic && nextCheck !== null && (
            <>
              Next check at about{' '}
              {new Date(next).toLocaleString(undefined, {
                weekday: 'short',
                hour: 'numeric',
                minute: '2-digit',
              })}
              .{' '}
            </>
          )}
          {automatic && failures > 0 && 'The last one did not succeed. '}
          {connected &&
            'This list belongs to your connected account and waits while you are disconnected.'}
        </p>
        {automatic && (
          <>
            <div>
              <ChipOption
                type="checkbox"
                checked={notifying}
                onChange={(on) => {
                  if (on) void allow();
                  else {
                    setDenied(false);
                    void change({ notify: false });
                  }
                }}
              >
                Tell me with a browser notification
              </ChipOption>
              {denied && (
                <div className="mt-2.5">
                  <Notice title="The browser did not allow notifications">
                    Changes still appear here. You can select the option again
                    to be asked again.
                  </Notice>
                </div>
              )}
            </div>
            {notifying && (
              <fieldset>
                <legend className="mb-1.5 font-semibold">Quiet hours</legend>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label="Quiet from"
                    value={settings.quiet?.from ?? 'off'}
                    onChange={(event) => {
                      const { value } = event.target;
                      void change({
                        quiet:
                          value === 'off'
                            ? null
                            : {
                                from: Number(value),
                                to: settings.quiet?.to ?? 8,
                              },
                      });
                    }}
                  >
                    <option value="off">None</option>
                    {HOURS.map((hour) => (
                      <option key={hour} value={hour}>
                        {clock(hour)}
                      </option>
                    ))}
                  </Select>
                  {settings.quiet && (
                    <>
                      to
                      <Select
                        aria-label="Quiet until"
                        value={settings.quiet.to}
                        onChange={(event) => {
                          void change({
                            quiet: {
                              from: settings.quiet?.from ?? 22,
                              to: Number(event.target.value),
                            },
                          });
                        }}
                      >
                        {HOURS.map((hour) => (
                          <option key={hour} value={hour}>
                            {clock(hour)}
                          </option>
                        ))}
                      </Select>
                    </>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  In this device’s time zone. What is found then is told
                  afterwards.
                </p>
              </fieldset>
            )}
          </>
        )}
        <div className="border-t border-line pt-4">
          {confirming ? (
            <>
              <p className="mb-2.5 font-medium">
                This removes the list, every change found and these settings. It
                cannot be undone.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  look="primary"
                  autoFocus
                  onClick={() => {
                    setConfirming(false);
                    void run(
                      { type: 'watch.deleteAll' },
                      { text: 'Watching is off and its data is deleted' },
                    );
                  }}
                >
                  Turn off and delete
                </Button>
                <Button
                  onClick={() => {
                    setConfirming(false);
                  }}
                >
                  Keep it
                </Button>
              </div>
            </>
          ) : (
            <Button
              look="quiet"
              onClick={() => {
                setConfirming(true);
              }}
            >
              Turn off watching and delete its data
            </Button>
          )}
        </div>
      </div>
    </Section>
  );
}
