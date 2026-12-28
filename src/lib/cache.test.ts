import { beforeEach, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  countCache,
  MAX_ENTRIES,
  MAX_TOTAL_CHARS,
  readCache,
  writeCache,
} from './cache';

const entry = (fetchedAt: number, size = 10) => ({
  body: 'x'.repeat(size),
  etag: null,
  nextPage: null,
  lastPage: null,
  fetchedAt,
});

beforeEach(() => {
  fakeBrowser.reset();
  vi.restoreAllMocks();
});

it('keeps the newest answers within the number and the total size', async () => {
  const now = Date.now();
  for (let i = 0; i < MAX_ENTRIES + 5; i++)
    await writeCache('guest', `small/${String(i)}`, entry(now + i));
  expect(await countCache()).toBe(MAX_ENTRIES);

  const size = 190_000;
  for (let i = 0; i < 40; i++)
    await writeCache(
      'guest',
      `large/${String(i)}`,
      entry(now + 1000 + i, size),
    );
  expect(await countCache()).toBe(Math.floor(MAX_TOTAL_CHARS / (size + 90)));
  expect(await readCache('guest', 'large/39')).not.toBeNull();
  expect(await readCache('guest', 'large/0')).toBeNull();
});

it('makes room and carries on when the browser refuses to store more', async () => {
  await writeCache('guest', 'a', entry(Date.now()));
  vi.spyOn(fakeBrowser.storage.session, 'set').mockRejectedValueOnce(
    new Error('Session storage quota bytes exceeded.'),
  );
  await writeCache('guest', 'b', entry(Date.now()));
  expect(await countCache()).toBe(0);
  await writeCache('guest', 'c', entry(Date.now()));
  expect(await countCache()).toBe(1);
});
