import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { LensError } from './errors';
import { keyOf, type WatchTarget } from './github/changes';
import type { GitHubClient } from './github/client';
import {
  backoff,
  changeItem,
  checkWatched,
  clearRead,
  DEFAULT_WATCH_SETTINGS,
  deleteWatching,
  markSeen,
  isQuiet,
  markEvents,
  MAX_WATCHED,
  nextCheck,
  notify,
  onAlarm,
  readWatching,
  schedule,
  setWatchSettings,
  stopWatching,
  unwatch,
  watch,
  WATCH_DAYS,
} from './watch';

const get = vi.fn();
const client = { get } as unknown as GitHubClient;
const signal = new AbortController().signal;
const START = new Date(2026, 11, 28, 12).getTime();
const HOUR = 3_600_000;
const at = (ms: number) => new Date(ms).toISOString();
const ISSUE: WatchTarget = {
  kind: 'issue',
  name: 'octo/demo',
  number: 11,
  title: 'A crash',
};
const PULL: WatchTarget = { ...ISSUE, kind: 'pull', number: 30 };
const REPO: WatchTarget = {
  kind: 'repository',
  name: 'octo/demo',
  number: null,
  title: 'octo/demo',
};

/** What GitHub answers now, by the end of the path. An error is thrown. */
let github: Record<string, unknown>;
const created = vi.fn();
let allowed = true;

const issue = (part = {}) => ({
  state: 'open',
  assignees: [],
  comments: 2,
  html_url: 'https://github.com/octo/demo/issues/11',
  closed_at: null,
  updated_at: at(START),
  state_reason: null,
  ...part,
});
const pull = (part = {}) => ({
  ...issue({ html_url: 'https://github.com/octo/demo/pull/30' }),
  draft: true,
  merged_at: null,
  review_comments: 0,
  head: { sha: 'a' },
  ...part,
});
const release = (tag: string, time: number) => ({
  tag_name: tag,
  name: null,
  html_url: `https://github.com/octo/demo/releases/tag/${tag}`,
  prerelease: false,
  published_at: at(time),
});
const newIssue = (id: number, time: number) => ({
  id,
  title: `Issue ${String(id)}`,
  html_url: `https://github.com/Octo/Demo/issues/${String(id)}`,
  created_at: at(time),
});

const check = (limit = 40) => checkWatched(client, 'guest', { signal, limit });
const texts = async () =>
  (await readWatching('guest')).events.map((e) => e.text);

beforeEach(() => {
  fakeBrowser.reset();
  vi.useFakeTimers({ now: START, toFake: ['Date'] });
  allowed = true;
  created.mockReset();
  vi.spyOn(fakeBrowser.notifications, 'create').mockImplementation(created);
  Object.assign(fakeBrowser, {
    permissions: {
      contains: () => Promise.resolve(allowed),
      remove: vi.fn(() => Promise.resolve(true)),
    },
  });
  github = {
    'issues/11': issue(),
    'pulls/30': pull(),
    'releases?per_page=10': [release('v1', START - HOUR)],
    search: { items: [] },
  };
  get.mockReset();
  get.mockImplementation((path: string) => {
    const key = path.startsWith('search/')
      ? 'search'
      : path.split('/').slice(3).join('/');
    const data = github[key];
    return data instanceof LensError
      ? Promise.reject(data)
      : Promise.resolve({ data, fetchedAt: Date.now(), stale: null });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('remembers first and then reports each change once', async () => {
  await watch('guest', ISSUE);
  await watch('guest', { ...ISSUE, name: 'Octo/Demo' });
  await watch('guest', PULL);
  await check();
  expect(await texts()).toEqual([]);

  github['issues/11'] = issue({
    state: 'closed',
    closed_at: at(START + HOUR),
    state_reason: 'not_planned',
    assignees: [{ login: 'hubot' }],
    comments: 4,
  });
  github['pulls/30'] = pull({ draft: false, head: { sha: 'b' } });
  await check();
  await check();
  expect((await texts()).sort()).toEqual([
    '2 new comments',
    'Assigned to hubot',
    'Closed as not planned',
    'New commits',
    'Ready for review',
  ]);

  // Removing what was read does not bring it back.
  await markEvents('guest', null, true);
  await clearRead('guest');
  await check();
  expect(await texts()).toEqual([]);

  github['pulls/30'] = pull({
    draft: false,
    head: { sha: 'b' },
    state: 'closed',
    merged_at: at(START + 2 * HOUR),
  });
  await check();
  expect(await texts()).toEqual(['Merged']);
});

it('reports releases and issues for newcomers since watching began', async () => {
  await watch('guest', REPO);
  await check();
  expect(get).toHaveBeenCalledTimes(1);

  vi.setSystemTime(START + 3 * HOUR);
  github['releases?per_page=10'] = [
    release('v2', START + HOUR),
    release('v1', START - HOUR),
    // An old release that came into view because another one was deleted.
    release('v0', START - 9 * HOUR),
  ];
  github.search = {
    items: [newIssue(5, START + HOUR), newIssue(4, START - HOUR)],
  };
  await check();
  const found = ['New issue for newcomers: Issue 5', 'Release v2'];
  expect(await texts()).toEqual(found);
  const search = new URLSearchParams(
    String(get.mock.calls.at(-1)?.[0]).split('?')[1],
  );
  expect(search.get('q')).toContain('is:public');
  expect(search.get('q')).toContain(`created:>=${at(START).slice(0, 19)}Z`);

  // GitHub's search learns of an issue late, and lists an old one again.
  vi.setSystemTime(START + 6 * HOUR);
  github.search = {
    items: [newIssue(6, START + 2.8 * HOUR), newIssue(5, START + HOUR)],
  };
  await check();
  expect(await texts()).toEqual(['New issue for newcomers: Issue 6', ...found]);
});

it('says once that something is gone, and keeps trying', async () => {
  await watch('guest', ISSUE);
  await check();
  github['issues/11'] = new LensError('not_found');
  await check();
  await check();
  expect(await texts()).toEqual([
    expect.stringMatching(/^No longer available/),
  ]);
  expect((await readWatching('guest')).items[0]?.problem).toBe('not_found');
  github['issues/11'] = issue({ comments: 3 });
  await check();
  expect((await readWatching('guest')).items[0]?.problem).toBeNull();
  expect((await texts())[0]).toBe('1 new comment');
});

it('never treats a saved copy as news, and keeps what it had checked', async () => {
  await watch('guest', PULL);
  await watch('guest', ISSUE);
  await check();
  const before = await readWatching('guest');
  vi.setSystemTime(START + HOUR);
  get.mockResolvedValue({
    data: issue({ comments: 9 }),
    stale: { code: 'offline' },
  });
  await expect(check()).rejects.toMatchObject({ code: 'offline' });
  expect(await readWatching('guest')).toEqual(before);
});

it('looks at what waited longest within the limit', async () => {
  for (const number of [1, 2, 3]) {
    github[`issues/${String(number)}`] = issue();
    await watch('guest', { ...ISSUE, number });
  }
  const asked = () =>
    get.mock.calls.map(([path]) => String(path).split('/').at(-1)).splice(0);
  await check(2);
  vi.setSystemTime(START + HOUR);
  get.mockClear();
  await check(1);
  expect(asked()).toEqual(['1']);
});

it('does not write after the account changed', async () => {
  await watch('guest', ISSUE);
  const controller = new AbortController();
  get.mockImplementation(() => {
    controller.abort();
    return Promise.resolve({ data: issue(), stale: null });
  });
  await expect(
    checkWatched(client, 'guest', { signal: controller.signal, limit: 9 }),
  ).rejects.toMatchObject({ code: 'cancelled' });
  expect((await readWatching('guest')).items[0]?.checkedAt).toBeNull();
  // Accounts never see each other's list.
  expect((await readWatching('user-1')).items).toEqual([]);
});

it('skips muted and ended things, and forgets what happened meanwhile', async () => {
  await watch('guest', ISSUE);
  await check();
  const key = keyOf(ISSUE);
  await changeItem('guest', key, { muted: true });
  github['issues/11'] = issue({ comments: 50 });
  get.mockClear();
  await check();
  expect(get).not.toHaveBeenCalled();
  await changeItem('guest', key, { muted: false });
  await check();
  expect(await texts()).toEqual([]);

  vi.setSystemTime(START + (WATCH_DAYS + 1) * 24 * HOUR);
  get.mockClear();
  await check();
  expect(get).not.toHaveBeenCalled();
  await changeItem('guest', key, { renew: true });
  await check();
  expect(get).toHaveBeenCalled();
});

it('has limits, and forgets old changes and removed things', async () => {
  await watch('guest', ISSUE);
  await check();
  github['issues/11'] = issue({ comments: 3 });
  await check();
  expect(await texts()).toHaveLength(1);
  vi.setSystemTime(START + 31 * 24 * HOUR);
  expect(await texts()).toHaveLength(0);
  vi.setSystemTime(START);
  await unwatch('guest', keyOf(ISSUE));
  expect(await texts()).toHaveLength(0);

  for (let number = 1; number <= MAX_WATCHED; number++)
    await watch('guest', { ...ISSUE, number });
  await expect(watch('guest', PULL)).rejects.toMatchObject({
    code: 'library_full',
  });
});

const settings = (part = {}) =>
  setWatchSettings('guest', {
    ...DEFAULT_WATCH_SETTINGS,
    every: 'hours',
    notify: true,
    ...part,
  });

it('has a timer only while someone wants one', async () => {
  await watch('guest', ISSUE);
  await schedule('guest');
  expect(await nextCheck()).toBeNull();
  await settings();
  await schedule('guest');
  const next = await nextCheck();
  expect(next).toBeGreaterThanOrEqual(START + 1.5 * HOUR);
  expect(next).toBeLessThanOrEqual(START + 3 * HOUR);
  // A restarted worker asks again, which must not push the check back.
  vi.setSystemTime(START + HOUR);
  await schedule('guest');
  expect(await nextCheck()).toBe(next);
  // The other account has no list, so nothing runs for it.
  await schedule('user-1');
  expect(await nextCheck()).toBeNull();
  await schedule('guest');
  await changeItem('guest', keyOf(ISSUE), { muted: true });
  await schedule('guest');
  expect(await nextCheck()).toBeNull();
});

const guest = () => Promise.resolve('guest');

it('waits longer after each failure and respects GitHub’s limit', async () => {
  await watch('guest', ISSUE);
  await settings();
  const run = vi.fn(() => Promise.reject(new LensError('network')));
  await onAlarm('watch', guest, run);
  const first = (await readWatching('guest')).pausedUntil;
  expect(first).toBeGreaterThan(START);
  await onAlarm('watch', guest, run);
  expect(run).toHaveBeenCalledTimes(1);

  vi.setSystemTime(first + 1);
  const retryAt = first + 50 * HOUR;
  run.mockRejectedValue(new LensError('rate_limited', retryAt));
  await onAlarm('watch', guest, run);
  expect(await readWatching('guest')).toMatchObject({
    failures: 2,
    pausedUntil: retryAt,
  });
  expect(backoff(0, 0)).toBe(12 * 60_000);
  expect(backoff(1, 0)).toBe(24 * 60_000);
  expect(backoff(50, 1)).toBeCloseTo(1.2 * 24 * HOUR);
});

async function changeOnce() {
  await watch('guest', ISSUE);
  await check();
  github['issues/11'] = issue({ comments: 3 });
}

it('tells once, outside quiet hours', async () => {
  await settings({ quiet: { from: 22, to: 8 } });
  await changeOnce();
  const night = new Date(2026, 11, 28, 23, 30).getTime();
  vi.setSystemTime(night);
  await onAlarm('watch', guest, () => check());
  expect(created).not.toHaveBeenCalled();
  const end = await fakeBrowser.alarms.get('watch-quiet-end');
  expect(end?.scheduledTime).toBe(new Date(2026, 11, 29, 8).getTime());

  vi.setSystemTime(new Date(2026, 11, 29, 8, 0, 5));
  const run = vi.fn();
  await onAlarm('watch-quiet-end', guest, run);
  expect(run).not.toHaveBeenCalled();
  expect(created).toHaveBeenCalledTimes(1);
  expect(created.mock.calls[0]?.[1]).toMatchObject({
    title: 'octo/demo #11',
    message: '1 new comment',
  });
  await notify('guest');
  expect(created).toHaveBeenCalledTimes(1);
});

it('stays silent without the setting or the permission', async () => {
  await settings({ notify: false, quiet: null });
  await changeOnce();
  await onAlarm('watch', guest, () => check());
  expect(await texts()).toHaveLength(1);
  // Turning it on later does not bring up old changes.
  await settings({ quiet: null });
  await notify('guest');
  // Neither does the browser repeat what someone found by hand.
  github['issues/11'] = issue({ comments: 9 });
  await check();
  await markSeen('guest');
  await notify('guest');
  allowed = false;
  github['issues/11'] = issue({ comments: 12 });
  await onAlarm('watch', guest, () => check());
  expect(created).not.toHaveBeenCalled();
});

it('does nothing after it was turned off', async () => {
  await settings();
  await watch('guest', ISSUE);
  await schedule('guest');
  await deleteWatching('guest');
  await stopWatching();
  expect(await nextCheck()).toBeNull();
  expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  const run = vi.fn();
  // A timer that was already on its way.
  await onAlarm('watch', guest, run);
  expect(run).not.toHaveBeenCalled();
});

it('does not bring deleted data back when a check was running', async () => {
  await watch('guest', ISSUE);
  get.mockImplementation(async () => {
    await deleteWatching('guest');
    return { data: issue(), stale: null };
  });
  await check();
  expect(await fakeBrowser.storage.local.get(null)).toEqual({});
});

it('knows quiet hours that cross midnight or do not', () => {
  const hour = (h: number) => new Date(2026, 0, 1, h);
  const night = { from: 22, to: 8 };
  expect([21, 22, 3, 7, 8].map((h) => isQuiet(night, hour(h)))).toEqual([
    false,
    true,
    true,
    true,
    false,
  ]);
  const day = { from: 9, to: 17 };
  expect([8, 9, 16, 17].map((h) => isQuiet(day, hour(h)))).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect(isQuiet(null, hour(3))).toBe(false);
});
