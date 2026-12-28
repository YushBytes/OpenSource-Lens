import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { LensError } from './errors';
import {
  addressOf,
  keyOf,
  look,
  lookForIssues,
  REPOSITORIES_PER_SEARCH,
  Snapshot,
  WatchTarget,
  type Change,
  type Look,
} from './github/changes';
import type { GitHubClient } from './github/client';

/**
 * Things that someone asked to watch, and what changed in them. Nothing is watched until they ask,
 * nothing runs in the background until they choose how often, and it all stays on this device,
 * separately for each account.
 */
export const WATCH_KEY = 'watch:v1:';
export const MAX_WATCHED = 50;
export const MAX_EVENTS = 200;
export const WATCH_DAYS = 90;
export const EVENT_DAYS = 30;
const DAY = 86_400_000;

export const INTERVALS = {
  manual: { name: 'Only when I ask', minutes: null },
  hours: { name: 'About every 3 hours', minutes: 180 },
  day: { name: 'About once a day', minutes: 1440 },
} as const;
export type Interval = keyof typeof INTERVALS;

const Hour = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(23));
export const WatchSettings = v.object({
  every: v.picklist(Object.keys(INTERVALS) as [Interval, ...Interval[]]),
  /** Messages from the browser. The inbox works without them. */
  notify: v.boolean(),
  /** Local hours without messages. `from` can be later than `to`. */
  quiet: v.nullable(v.object({ from: Hour, to: Hour })),
});
export type WatchSettings = v.InferOutput<typeof WatchSettings>;
export const DEFAULT_WATCH_SETTINGS: WatchSettings = {
  every: 'manual',
  notify: false,
  quiet: { from: 22, to: 8 },
};

const Code = v.nullable(v.picklist(['not_found', 'forbidden']));
const ItemSchema = v.object({
  ...WatchTarget.entries,
  addedAt: v.number(),
  /** Watching ends by itself, so that nothing is asked for that nobody remembers. */
  until: v.number(),
  muted: v.boolean(),
  checkedAt: v.nullable(v.number()),
  problem: Code,
  snapshot: v.nullable(Snapshot),
});
export type WatchItem = v.InferOutput<typeof ItemSchema>;
const EventSchema = v.object({
  id: v.string(),
  key: v.string(),
  /** What it happened to. */
  name: v.string(),
  title: v.string(),
  text: v.string(),
  url: v.pipe(v.string(), v.startsWith('https://github.com/')),
  at: v.nullable(v.string()),
  foundAt: v.number(),
  read: v.boolean(),
  /** The browser has shown it, or did not have to. */
  notified: v.boolean(),
});
export type WatchEvent = v.InferOutput<typeof EventSchema>;

export interface Watching {
  items: WatchItem[];
  /** Newest first. */
  events: WatchEvent[];
  settings: WatchSettings;
  /** Failed background checks in a row, and when the next may run. */
  failures: number;
  pausedUntil: number;
}
const EMPTY: Watching = {
  items: [],
  events: [],
  settings: DEFAULT_WATCH_SETTINGS,
  failures: 0,
  pausedUntil: 0,
};
const StoredSchema = v.object({
  items: v.array(v.unknown()),
  events: v.array(v.unknown()),
  settings: v.fallback(WatchSettings, DEFAULT_WATCH_SETTINGS),
  failures: v.number(),
  pausedUntil: v.number(),
});

/** One damaged entry must not hide the rest. */
const readEach = <S extends v.GenericSchema>(schema: S, items: unknown[]) =>
  items.flatMap((item): v.InferOutput<S>[] => {
    const entry = v.safeParse(schema, item);
    return entry.success ? [entry.output] : [];
  });

export async function readWatching(account: string): Promise<Watching> {
  const key = WATCH_KEY + account;
  const stored = v.safeParse(
    StoredSchema,
    (await browser.storage.local.get(key))[key],
  );
  if (!stored.success) return EMPTY;
  const oldest = Date.now() - EVENT_DAYS * DAY;
  return {
    ...stored.output,
    items: readEach(ItemSchema, stored.output.items),
    events: readEach(EventSchema, stored.output.events).filter(
      (e) => e.foundAt > oldest,
    ),
  };
}

let writing: Promise<unknown> = Promise.resolve();

/** Changes run one after another, so that two at once cannot overwrite each other. */
function update(account: string, change: (now: Watching) => Watching) {
  const next = writing.then(async () => {
    const before = await readWatching(account);
    const watching = change(before);
    // Nothing to write, and after a deletion nothing may come back.
    if (watching !== before)
      await browser.storage.local.set({ [WATCH_KEY + account]: watching });
    return watching;
  });
  writing = next.catch(() => undefined);
  return next;
}

export const isActive = (item: WatchItem, now: number) =>
  !item.muted && item.until > now;

export const watch = (account: string, target: WatchTarget) =>
  update(account, (now) => {
    const key = keyOf(target);
    if (now.items.some((i) => keyOf(i) === key)) return now;
    if (now.items.length >= MAX_WATCHED) throw new LensError('library_full');
    const addedAt = Date.now();
    const item: WatchItem = {
      ...target,
      addedAt,
      until: addedAt + WATCH_DAYS * DAY,
      muted: false,
      checkedAt: null,
      problem: null,
      snapshot: null,
    };
    return { ...now, items: [item, ...now.items] };
  });

/** Also removes what was found, because nobody asked to keep it. */
export const unwatch = (account: string, key: string) =>
  update(account, (now) => ({
    ...now,
    items: now.items.filter((i) => keyOf(i) !== key),
    events: now.events.filter((e) => e.key !== key),
  }));

export const changeItem = (
  account: string,
  key: string,
  change: { muted: boolean } | { renew: true },
) =>
  update(account, (now) => ({
    ...now,
    items: now.items.map((i) =>
      keyOf(i) !== key
        ? i
        : 'renew' in change
          ? { ...i, until: Date.now() + WATCH_DAYS * DAY }
          : // What happened while it was muted is not news.
            { ...i, muted: change.muted, snapshot: null },
    ),
  }));

export const markEvents = (
  account: string,
  /** Null means all of them. */
  ids: string[] | null,
  read: boolean,
) =>
  update(account, (now) => ({
    ...now,
    events: now.events.map((e) =>
      ids === null || ids.includes(e.id) ? { ...e, read, notified: true } : e,
    ),
  }));

export const clearRead = (account: string) =>
  update(account, (now) => ({
    ...now,
    events: now.events.filter((e) => !e.read),
  }));

export const setWatchSettings = (account: string, settings: WatchSettings) =>
  update(account, (now) => ({
    ...now,
    settings,
    failures: 0,
    pausedUntil: 0,
  }));

export function deleteWatching(account: string) {
  const next = writing.then(() =>
    browser.storage.local.remove(WATCH_KEY + account),
  );
  writing = next.catch(() => undefined);
  return next;
}

/** Saves a look and its changes together, so that a stop in between can neither lose nor repeat one. */
function record(account: string, key: string, found: Look, now: number) {
  return update(account, (state) => {
    const item = state.items.find((i) => keyOf(i) === key);
    // Someone stopped watching or muted it while the answer was on its way.
    if (!item || item.muted) return state;
    return {
      ...state,
      items: state.items.map((i) =>
        i === item
          ? { ...i, snapshot: found.snapshot, checkedAt: now, problem: null }
          : i,
      ),
      events: addEvents(state, item, found.changes, now),
    };
  });
}

function addEvents(
  { events, settings }: Watching,
  item: WatchItem,
  changes: Change[],
  now: number,
): WatchEvent[] {
  const key = keyOf(item);
  const known = new Set(events.map((e) => e.id));
  const added = changes
    .map(({ source, text, url, at }) => ({
      id: `${key} ${source}`,
      key,
      name: item.number ? `${item.name} #${String(item.number)}` : item.name,
      title: item.title,
      text,
      url,
      at,
      foundAt: now,
      read: false,
      notified: !settings.notify,
    }))
    .filter((e) => !known.has(e.id));
  return [...added, ...events].slice(0, MAX_EVENTS);
}

const recordProblem = (
  account: string,
  key: string,
  problem: 'not_found' | 'forbidden',
  now: number,
) =>
  update(account, (state) => {
    const item = state.items.find((i) => keyOf(i) === key);
    if (!item) return state;
    const change = {
      source: `gone ${String(now)}`,
      text: 'No longer available. It may be private, moved or deleted.',
      url: addressOf(item),
      at: null,
    };
    return {
      ...state,
      items: state.items.map((i) =>
        i === item ? { ...i, problem, checkedAt: now } : i,
      ),
      // Said once. Later checks still try, in case it comes back.
      events: item.problem
        ? state.events
        : addEvents(state, item, [change], now),
    };
  });

const AT_ONCE = 4;

/**
 * Looks at what waited longest, at most `limit` things. Each result is saved at once, so a stopped
 * worker continues where it was. Throws what kept it from going on.
 */
export async function checkWatched(
  client: GitHubClient,
  account: string,
  { signal, limit }: { signal: AbortSignal; limit: number },
) {
  const { items } = await readWatching(account);
  const due = items
    .filter((i) => isActive(i, Date.now()))
    .sort((a, b) => (a.checkedAt ?? 0) - (b.checkedAt ?? 0))
    .slice(0, limit);
  const stop = () => {
    if (signal.aborted) throw new LensError('cancelled');
  };
  const checkOne = async (item: WatchItem) => {
    const key = keyOf(item);
    const now = Date.now();
    try {
      const found = await look(client, item, item.snapshot, {
        signal,
        since: item.addedAt,
        now,
      });
      // The account may have changed while GitHub answered.
      stop();
      await record(account, key, found, now);
    } catch (thrown) {
      const { code } = LensError.from(thrown);
      if (code !== 'not_found' && code !== 'forbidden') throw thrown;
      stop();
      await recordProblem(account, key, code, now);
    }
  };
  for (let i = 0; i < due.length; i += AT_ONCE)
    await Promise.all(due.slice(i, i + AT_ONCE).map(checkOne));

  const checked = new Set(due.map(keyOf));
  const repositories = (await readWatching(account)).items.flatMap((i) =>
    checked.has(keyOf(i)) &&
    !i.muted &&
    !i.problem &&
    i.snapshot?.kind === 'repository' &&
    // The first look only remembers.
    items.some((old) => keyOf(old) === keyOf(i) && old.snapshot)
      ? [{ item: i, name: i.name, snapshot: i.snapshot }]
      : [],
  );
  for (let i = 0; i < repositories.length; i += REPOSITORIES_PER_SEARCH) {
    const group = repositories.slice(i, i + REPOSITORIES_PER_SEARCH);
    const now = Date.now();
    const found = await lookForIssues(client, group, { signal, now });
    stop();
    for (const { item, name } of group) {
      const result = found.get(name);
      if (result) await record(account, keyOf(item), result, now);
    }
  }
  await update(account, (state) =>
    state.failures > 0 ? { ...state, failures: 0, pausedUntil: 0 } : state,
  );
}

const ALARM = 'watch';
const QUIET_ALARM = 'watch-quiet-end';
const FIRST_WAIT_MINUTES = 15;

/** Waits longer after each failure, at different moments for different people. */
export function backoff(failures: number, random = Math.random()) {
  const minutes = Math.min(1440, FIRST_WAIT_MINUTES * 2 ** failures);
  return minutes * (0.8 + 0.4 * random) * 60_000;
}

/** Sets or removes the browser's timer. The browser can lose it, so every start calls this. */
export async function schedule(account: string) {
  const { items, settings } = await readWatching(account);
  const { minutes } = INTERVALS[settings.every];
  const wanted = minutes !== null && items.some((i) => isActive(i, Date.now()));
  const existing = await browser.alarms.get(ALARM);
  if (!wanted) {
    await browser.alarms.clear(ALARM);
    await browser.alarms.clear(QUIET_ALARM);
  } else if (existing?.periodInMinutes !== minutes) {
    await browser.alarms.create(ALARM, {
      // Not everyone at the same time.
      delayInMinutes: minutes * (0.5 + Math.random() / 2),
      periodInMinutes: minutes,
    });
  }
}

/** When the browser's timer runs next, if there is one. */
export const nextCheck = async () =>
  (await browser.alarms.get(ALARM))?.scheduledTime ?? null;

export function isQuiet(quiet: WatchSettings['quiet'], date: Date) {
  if (!quiet || quiet.from === quiet.to) return false;
  const hour = date.getHours();
  return quiet.from < quiet.to
    ? hour >= quiet.from && hour < quiet.to
    : hour >= quiet.from || hour < quiet.to;
}

/** Someone who checks by hand sees the result, so the browser need not repeat it. */
export const markSeen = (account: string) =>
  update(account, (state) =>
    state.events.every((e) => e.notified)
      ? state
      : {
          ...state,
          events: state.events.map((e) => ({ ...e, notified: true })),
        },
  );

/** The permission can be taken back in the browser's own settings at any time. */
export const canNotify = () =>
  browser.permissions.contains({ permissions: ['notifications'] });

/** One message for everything new. During quiet hours it waits for their end. */
export async function notify(account: string) {
  const { events, settings } = await readWatching(account);
  const fresh = events.filter((e) => !e.notified && !e.read);
  if (!settings.notify || fresh.length === 0 || !(await canNotify())) return;
  const now = new Date();
  if (isQuiet(settings.quiet, now)) {
    const end = new Date(now);
    end.setHours(settings.quiet?.to ?? 0, 0, 0, 0);
    if (end <= now) end.setDate(end.getDate() + 1);
    await browser.alarms.create(QUIET_ALARM, { when: end.getTime() });
    return;
  }
  const [first] = fresh;
  await browser.notifications.create(ALARM, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    title:
      fresh.length === 1 && first
        ? first.name
        : `${String(fresh.length)} changes in what you watch`,
    message: fresh
      .slice(0, 3)
      .map((e) => (fresh.length === 1 ? e.text : `${e.name}: ${e.text}`))
      .join('\n'),
  });
  const shown = new Set(fresh.map((e) => e.id));
  await update(account, (state) => ({
    ...state,
    events: state.events.map((e) =>
      shown.has(e.id) ? { ...e, notified: true } : e,
    ),
  }));
}

/** Answers the browser's timers. `run` checks as the current account and cancels when it changes. */
export async function onAlarm(
  name: string,
  currentAccount: () => Promise<string>,
  run: () => Promise<void>,
) {
  if (name !== ALARM && name !== QUIET_ALARM) return;
  const account = await currentAccount();
  if (name === ALARM) {
    const { settings, pausedUntil } = await readWatching(account);
    if (settings.every !== 'manual' && pausedUntil <= Date.now()) {
      try {
        await run();
      } catch (thrown) {
        const error = LensError.from(thrown);
        if (error.code === 'cancelled') return;
        await update(account, (state) =>
          state.items.length === 0
            ? state
            : {
                ...state,
                failures: state.failures + 1,
                pausedUntil: Math.max(
                  error.retryAt ?? 0,
                  Date.now() + backoff(state.failures),
                ),
              },
        );
      }
    }
  }
  if ((await currentAccount()) === account) await notify(account);
  await schedule(await currentAccount());
}

/** Ends every timer and gives the browser permission back. */
export async function stopWatching() {
  await browser.alarms.clearAll();
  await browser.permissions
    .remove({ permissions: ['notifications'] })
    .catch(() => false);
}
